Error.stackTraceLimit = Infinity;

GameGlobal.oldFetch = GameGlobal.fetch;
if (!GameGlobal.oldFetch) {
    throw new Error('fetch is not defined');
}
GameGlobal.fetch = undefined; // remove fetch to follow wx

// 移动端小游戏性能与清晰度优化：
// 1. 缓存 wx.getWindowInfo / wx.getSystemInfoSync，根除高频 onTouchMove 触发每秒上千次同步 JNI 阻塞导致冻帧；
// 2. 按物理短边 1080p 自适应 DPR（1080p 手机跑原生清晰度，2K+ 屏控在 1080p），告别 540p 模糊；
// 3. 对 120~240Hz 高刷屏的 wx.onTouchMove 做每帧合并节流，并在 touchend/touchcancel 前同步冲刷保证事件顺序。
(function () {
    var TARGET_SHORT_PX = 1080;
    var BOOT_TIME = Date.now();

    function normalizeDprObj(obj) {
        if (!obj || typeof obj !== 'object') return obj;
        var out = {};
        for (var k in obj) { out[k] = obj[k]; }
        var w = typeof out.windowWidth === 'number' && out.windowWidth > 0 ? out.windowWidth : (out.screenWidth || 0);
        var h = typeof out.windowHeight === 'number' && out.windowHeight > 0 ? out.windowHeight : (out.screenHeight || 0);
        var shortEdge = w > 0 && h > 0 ? Math.min(w, h) : 0;
        var maxDpr = shortEdge > 0 ? Math.max(2.0, TARGET_SHORT_PX / shortEdge) : 2.5;
        if (typeof out.pixelRatio === 'number' && out.pixelRatio > maxDpr) {
            out.pixelRatio = maxDpr;
        }
        if (typeof out.devicePixelRatio === 'number' && out.devicePixelRatio > maxDpr) {
            out.devicePixelRatio = maxDpr;
        }
        return out;
    }

    function getCacheTtl(cached) {
        var now = Date.now();
        if (now - BOOT_TIME < 2500) return 250;
        if (cached && typeof cached.windowWidth === 'number' && typeof cached.windowHeight === 'number' && cached.windowWidth < cached.windowHeight) {
            return 250;
        }
        return 2000;
    }

    if (typeof wx !== 'undefined' && wx) {
        try {
            var cachedSys = null;
            var cachedSysAt = 0;
            var cachedWin = null;
            var cachedWinAt = 0;

            var invalidateCache = function () {
                cachedSys = null;
                cachedSysAt = 0;
                cachedWin = null;
                cachedWinAt = 0;
            };

            if (typeof wx.getSystemInfoSync === 'function') {
                var origSys = wx.getSystemInfoSync.bind(wx);
                wx.getSystemInfoSync = function () {
                    var now = Date.now();
                    if (!cachedSys || (now - cachedSysAt) >= getCacheTtl(cachedSys)) {
                        cachedSys = normalizeDprObj(origSys());
                        cachedSysAt = now;
                    }
                    return cachedSys;
                };
            }

            if (typeof wx.getWindowInfo === 'function') {
                var origWin = wx.getWindowInfo.bind(wx);
                wx.getWindowInfo = function () {
                    var now = Date.now();
                    if (!cachedWin || (now - cachedWinAt) >= getCacheTtl(cachedWin)) {
                        cachedWin = normalizeDprObj(origWin());
                        cachedWinAt = now;
                    }
                    return cachedWin;
                };
            }

            if (typeof wx.onWindowResize === 'function') {
                wx.onWindowResize(invalidateCache);
            }

            // 合并 120~240Hz 高频 onTouchMove 至至多每帧一次，touchend/touchcancel 时先同步冲刷未派发的移动
            if (typeof wx.onTouchMove === 'function') {
                var origOnTouchMove = wx.onTouchMove.bind(wx);
                var flushers = [];

                var flushAllPendingMoves = function () {
                    for (var i = 0; i < flushers.length; i++) {
                        flushers[i]();
                    }
                };

                if (typeof wx.onTouchEnd === 'function') {
                    var origOnTouchEnd = wx.onTouchEnd.bind(wx);
                    wx.onTouchEnd = function (cb) {
                        if (typeof cb !== 'function') return origOnTouchEnd(cb);
                        return origOnTouchEnd(function (ev) {
                            flushAllPendingMoves();
                            cb(ev);
                        });
                    };
                }

                if (typeof wx.onTouchCancel === 'function') {
                    var origOnTouchCancel = wx.onTouchCancel.bind(wx);
                    wx.onTouchCancel = function (cb) {
                        if (typeof cb !== 'function') return origOnTouchCancel(cb);
                        return origOnTouchCancel(function (ev) {
                            flushAllPendingMoves();
                            cb(ev);
                        });
                    };
                }

                var rafFn = typeof GameGlobal !== 'undefined' && typeof GameGlobal.requestAnimationFrame === 'function'
                    ? GameGlobal.requestAnimationFrame.bind(GameGlobal)
                    : (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : function (fn) { return setTimeout(fn, 16); });

                wx.onTouchMove = function (cb) {
                    if (typeof cb !== 'function') return origOnTouchMove(cb);
                    var lastDispatch = 0;
                    var pendingEv = null;
                    var scheduled = false;

                    var flush = function () {
                        scheduled = false;
                        if (!pendingEv) return;
                        var ev = pendingEv;
                        pendingEv = null;
                        lastDispatch = Date.now();
                        cb(ev);
                    };
                    flushers.push(flush);

                    return origOnTouchMove(function (ev) {
                        var now = Date.now();
                        if (!pendingEv && (now - lastDispatch) >= 14) {
                            lastDispatch = now;
                            cb(ev);
                            return;
                        }
                        if (!pendingEv) {
                            pendingEv = {
                                touches: ev.touches,
                                changedTouches: ev.changedTouches ? ev.changedTouches.slice() : [],
                                timeStamp: ev.timeStamp
                            };
                        } else {
                            pendingEv.touches = ev.touches;
                            pendingEv.timeStamp = ev.timeStamp;
                            var incoming = ev.changedTouches || [];
                            var merged = pendingEv.changedTouches;
                            for (var j = 0; j < incoming.length; j++) {
                                var t = incoming[j];
                                var replaced = false;
                                for (var m = 0; m < merged.length; m++) {
                                    if (merged[m].identifier === t.identifier) {
                                        merged[m] = t;
                                        replaced = true;
                                        break;
                                    }
                                }
                                if (!replaced) merged.push(t);
                            }
                        }
                        if (!scheduled) {
                            scheduled = true;
                            rafFn(flush);
                        }
                    });
                };
            }

            if (typeof wx.setPreferredFramesPerSecond === 'function') {
                wx.setPreferredFramesPerSecond(60);
            }
        } catch (e) {}
    }
})();
