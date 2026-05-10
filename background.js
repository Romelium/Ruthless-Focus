if (typeof browser === 'undefined') {
    var browser = chrome;
}

const DEFAULT_SITES = ["facebook.com", "reddit.com", "twitter.com", "instagram.com"];

// Caches
let blockBuffer = null;
let customBlockedSites = new Set();
let exceptionSites = new Set();

let initPromise = initialize();

async function initialize() {
    // 1. Load the 30MB list as raw bytes (Takes ~10ms, tiny memory footprint)
    try {
        const response = await fetch(browser.runtime.getURL('block.txt'));
        blockBuffer = new Uint8Array(await response.arrayBuffer());
    } catch (err) {
        console.error('Failed to load block.txt:', err);
    }

    // 2. Load custom user rules
    const res = await browser.storage.local.get(['customBlockedSites', 'exceptionSites', 'blockedSites']);
    let custom = res.customBlockedSites;
    if (!custom && res.blockedSites) {
        custom = res.blockedSites; // Migration
        await browser.storage.local.set({ customBlockedSites: custom });
    }
    customBlockedSites = new Set((custom || []).map(s => s.toLowerCase()));
    exceptionSites = new Set((res.exceptionSites || []).map(s => s.toLowerCase()));
}

/**
 * Binary search over a raw Uint8Array. Extremely fast O(log N).
 * Relies on block.txt being alphabetically sorted with Linux LF (\n).
 */
function binarySearchDomain(targetDomain) {
    if (!blockBuffer) return false;

    const encoder = new TextEncoder();
    const targetBytes = encoder.encode(targetDomain);
    let left = 0;
    let right = blockBuffer.length - 1;

    while (left <= right) {
        let mid = Math.floor((left + right) / 2);

        // Seek backwards to start of line
        let lineStart = mid;
        while (lineStart > 0 && blockBuffer[lineStart - 1] !== 10) lineStart--; // 10 is \n

        // Seek forwards to end of line
        let lineEnd = mid;
        while (lineEnd < blockBuffer.length && blockBuffer[lineEnd] !== 10 && blockBuffer[lineEnd] !== 13) lineEnd++; // 13 is \r

        // Compare bytes
        let cmp = 0;
        let len = Math.min(targetBytes.length, lineEnd - lineStart);
        for (let i = 0; i < len; i++) {
            if (blockBuffer[lineStart + i] !== targetBytes[i]) {
                cmp = blockBuffer[lineStart + i] - targetBytes[i];
                break;
            }
        }

        if (cmp === 0) cmp = (lineEnd - lineStart) - targetBytes.length;
        if (cmp === 0) return true; // Found exact match

        if (cmp < 0) left = lineEnd + 1;  // line is smaller, look right
        else right = lineStart - 1;       // line is larger, look left
    }
    return false;
}

browser.storage.onChanged.addListener((changes) => {
    if (changes.customBlockedSites) customBlockedSites = new Set(changes.customBlockedSites.newValue.map(s => s.toLowerCase()));
    if (changes.exceptionSites) exceptionSites = new Set(changes.exceptionSites.newValue.map(s => s.toLowerCase()));
});

browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'checkBlocked') {
        initPromise.then(() => {
            let isBlocked = false;

            try {
                const urlObj = new URL(msg.url);
                const hostname = urlObj.hostname.toLowerCase();

                // 1. Exceptions (Always highest priority)
                let isException = false;
                for (let e of exceptionSites) {
                    if (hostname === e || hostname.endsWith('.' + e)) {
                        isException = true; break;
                    }
                }

                if (!isException) {
                    // 2. Binary search on 30MB buffer (checks subdomains too)
                    let parts = hostname.split('.');
                    for (let i = 0; i < parts.length; i++) {
                        if (binarySearchDomain(parts.slice(i).join('.'))) {
                            isBlocked = true;
                            break;
                        }
                    }

                    // 3. Check custom wildcards
                    if (!isBlocked) {
                        for (let site of customBlockedSites) {
                            if (site.replace(/\*/g, '').trim().length === 0) continue;
                            let pattern = site.replace(/\*+/g, '*');
                            if (!pattern.includes('*')) pattern = '*' + pattern + '*';
                            const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                            const regexPattern = '^' + escaped.replace(/\\\*/g, '.*') + '$';
                            if (new RegExp(regexPattern, 'i').test(msg.url)) {
                                isBlocked = true; break;
                            }
                        }
                    }
                }
            } catch (err) {}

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
