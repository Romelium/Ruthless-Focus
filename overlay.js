if (typeof browser === 'undefined') {
    var browser = chrome;
}

(function() {
    // Prevent duplicate injection
    if (document.getElementById('focus-blocker-overlay-host')) return;

    // Check immediately on document_start
    browser.runtime.sendMessage({ action: 'checkBlocked', url: window.location.href }).then((response) => {
        if (response && response.isBlocked) initBlock();
    });

    function initBlock() {
        if (document.getElementById('focus-blocker-overlay-host')) return;

        // 1. Setup transparent host spanning the whole viewport
        const host = document.createElement('div');
        host.id = 'focus-blocker-overlay-host';
        Object.assign(host.style, {
            position: 'fixed', inset: '0', width: '100vw', height: '100vh', 
            pointerEvents: 'auto', zIndex: '2147483647', background: '#000',
            display: 'block', margin: '0', padding: '0'
        });

        // 2. Attach Shadow DOM & Insert GIF
        const shadow = host.attachShadow({mode: 'closed'});
        const gif = document.createElement('img');

        // Force the GIF to cover the entire screen
        Object.assign(gif.style, {
            width: '100%', height: '100%', objectFit: 'cover', 
            pointerEvents: 'none', display: 'block', margin: '0', padding: '0'
        });

        shadow.appendChild(gif);
        (document.documentElement || document.body).appendChild(host);

        let animationStarted = false;

        function startAnimation() {
            if (animationStarted) return;
            animationStarted = true;

            browser.runtime.sendMessage({ action: 'incrementCount' });
            browser.runtime.sendMessage({ action: 'playAudio' });
            gif.src = browser.runtime.getURL('blocked.gif');

            // Close the tab after the animation finishes
            setTimeout(() => {
                browser.runtime.sendMessage({ action: 'close-this-tab' });
            }, 9050);
        }

        if (document.visibilityState === 'visible') {
            startAnimation();
        } else {
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') startAnimation();
            });
        }

        // 3. Bruteforce suppress underlying media and UI elements
        const style = document.createElement('style');
        style.textContent = `video, audio, iframe, embed, object { display: none !important; visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }`;
        (document.head || document.documentElement).appendChild(style);

        // 4. Trap and prevent all user interaction keys/clicks
        const blockEvent = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
        ['click', 'dblclick', 'auxclick', 'contextmenu', 'pointerdown', 'pointerup', 
         'touchstart', 'touchend', 'keydown', 'keypress', 'keyup'].forEach(ev => {
            window.addEventListener(ev, blockEvent, { capture: true, passive: false });
        });

        // 5. Ensure existing and dynamically loaded media stays muted and paused
        const suppressMedia = () => {
            document.querySelectorAll('video, audio').forEach(v => { v.pause(); v.muted = true; });
        };
        suppressMedia();
        new MutationObserver(suppressMedia).observe(document.documentElement, { childList: true, subtree: true });
    }
})();
