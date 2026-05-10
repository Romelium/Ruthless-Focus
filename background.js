if (typeof browser === 'undefined') {
    var browser = chrome;
}

const DEFAULT_SITES = ["facebook.com", "reddit.com", "twitter.com", "instagram.com"];

// Cache blocklist in memory for extremely fast synchronous responses to content scripts
let cachedBlockedSites = null;
let initPromise = browser.storage.local.get(['blockedSites']).then((res) => {
    cachedBlockedSites = res.blockedSites || DEFAULT_SITES;
});
browser.storage.onChanged.addListener((changes) => {
    if (changes.blockedSites) cachedBlockedSites = changes.blockedSites.newValue;
});

browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'checkBlocked') {
        initPromise.then(() => {
            let isBlocked = false;
            for (let site of cachedBlockedSites) {
                if (site.replace(/\*/g, '').trim().length === 0) continue;
                let pattern = site.replace(/\*+/g, '*');
                if (!pattern.includes('*')) pattern = '*' + pattern + '*';
                const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const regexPattern = '^' + escaped.replace(/\\\*/g, '.*') + '$';
                if (new RegExp(regexPattern, 'i').test(msg.url)) {
                    isBlocked = true; break;
                }
            }
            sendResponse({ isBlocked });
        });
        return true; // Keep message channel open for async response
    } else if (msg.action === 'playAudio') {
        if (typeof chrome !== 'undefined' && chrome.offscreen) {
            chrome.offscreen.hasDocument().then(hasDoc => {
                if (!hasDoc) {
                    return chrome.offscreen.createDocument({
                        url: 'offscreen.html',
                        reasons: ['AUDIO_PLAYBACK'],
                        justification: 'Play blocked sound'
                    });
                }
            }).then(() => {
                chrome.runtime.sendMessage({ action: 'offscreenPlayAudio' });
            }).catch(console.error);
        } else {
            let audio = new Audio(browser.runtime.getURL('blocked.mp3'));
            audio.loop = false;
            audio.play().catch(console.error);
        }
    } else if (msg.action === 'incrementCount') {
        browser.storage.local.get(['blockCount']).then((res) => {
            browser.storage.local.set({ blockCount: (res.blockCount || 0) + 1 });
        });
    } else if (msg.action === 'close-this-tab') {
        if (sender && sender.tab && sender.tab.id) {
            browser.tabs.remove(sender.tab.id).catch(console.error);
        }
    }
    return false;
});
