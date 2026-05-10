if (typeof browser === 'undefined') {
    var browser = chrome;
}

const DEFAULT_SITES = ["facebook.com", "reddit.com", "twitter.com", "instagram.com"];

document.addEventListener('DOMContentLoaded', () => {
    const siteInput = document.getElementById('siteInput');
    const addBtn = document.getElementById('addBtn');
    const siteList = document.getElementById('siteList');
    const blockCountEl = document.getElementById('blockCount');

    // Load initial data
    browser.storage.local.get(['blockedSites', 'blockCount']).then((res) => {
        blockCountEl.textContent = res.blockCount || 0;
        
        const sites = res.blockedSites || [...DEFAULT_SITES];
        renderList(sites);
    });

    // Add new site / wildcard pattern
    addBtn.addEventListener('click', () => {
        let newSite = siteInput.value.trim().toLowerCase();
        
        // Sanitize multiple asterisks
        newSite = newSite.replace(/\*+/g, '*');

        if (newSite.replace(/\*/g, '').trim().length === 0) {
            alert("Pattern is too broad! You cannot block the entire internet.");
            siteInput.value = '';
            return;
        }

        if (newSite) {
            browser.storage.local.get(['blockedSites']).then((res) => {
                const sites = res.blockedSites || [...DEFAULT_SITES];
                // Prevent duplicate entries
                if (!sites.includes(newSite)) {
                    sites.push(newSite);
                    browser.storage.local.set({ blockedSites: sites }).then(() => {
                        renderList(sites);
                        siteInput.value = '';
                    });
                } else {
                    siteInput.value = ''; // Clear if it already exists
                }
            });
        }
    });

    // Allow pressing "Enter"
    siteInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') addBtn.click();
    });

    function renderList(sites) {
        siteList.innerHTML = '';
        sites.forEach(site => {
            const li = document.createElement('li');
            li.textContent = site;
            const removeBtn = document.createElement('button');
            removeBtn.textContent = 'Remove';
            removeBtn.className = 'remove-btn';
            removeBtn.onclick = () => removeSite(site);
            li.appendChild(removeBtn);
            siteList.appendChild(li);
        });
    }

    function removeSite(siteToRemove) {
        browser.storage.local.get(['blockedSites']).then((res) => {
            let sites = res.blockedSites || [...DEFAULT_SITES];
            sites = sites.filter(site => site !== siteToRemove);
            browser.storage.local.set({ blockedSites: sites }).then(() => {
                renderList(sites);
            });
        });
    }
});
