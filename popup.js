if (typeof browser === 'undefined') {
    var browser = chrome;
}

document.addEventListener('DOMContentLoaded', () => {
    const siteInput = document.getElementById('siteInput');
    const addBtn = document.getElementById('addBtn');
    const siteList = document.getElementById('siteList');

    const excInput = document.getElementById('excInput');
    const addExcBtn = document.getElementById('addExcBtn');
    const excList = document.getElementById('excList');

    const blockCountEl = document.getElementById('blockCount');

    function loadData() {
        browser.storage.local.get(['customBlockedSites', 'exceptionSites', 'blockCount', 'blockedSites']).then((res) => {
            blockCountEl.textContent = res.blockCount || 0;

            let customSites = res.customBlockedSites || res.blockedSites || [];

            renderList(customSites, siteList, removeSite);
            renderList(res.exceptionSites || [], excList, removeException);
        });
    }

    loadData();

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
            browser.storage.local.get(['customBlockedSites', 'blockedSites']).then((res) => {
                const sites = res.customBlockedSites || res.blockedSites || [];
                if (!sites.includes(newSite)) {
                    sites.push(newSite);
                    browser.storage.local.set({ customBlockedSites: sites }).then(() => {
                        renderList(sites, siteList, removeSite);
                        siteInput.value = '';
                    });
                } else {
                    siteInput.value = '';
                }
            });
        }
    });

    addExcBtn.addEventListener('click', () => {
        let newSite = excInput.value.trim().toLowerCase();
        newSite = newSite.replace(/^\*\./, ''); // Clean leading asterisks automatically
        if (newSite) {
            browser.storage.local.get(['exceptionSites']).then((res) => {
                const sites = res.exceptionSites || [];
                if (!sites.includes(newSite)) {
                    sites.push(newSite);
                    browser.storage.local.set({ exceptionSites: sites }).then(() => {
                        renderList(sites, excList, removeException);
                        excInput.value = '';
                    });
                } else {
                    excInput.value = '';
                }
            });
        }
    });

    siteInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addBtn.click(); });
    excInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addExcBtn.click(); });

    function renderList(sites, container, removeFn) {
        container.innerHTML = '';
        sites.forEach(site => {
            const li = document.createElement('li');
            li.textContent = site;
            const removeBtn = document.createElement('button');
            removeBtn.textContent = 'Remove';
            removeBtn.className = 'remove-btn';
            removeBtn.onclick = () => removeFn(site);
            li.appendChild(removeBtn);
            container.appendChild(li);
        });
    }

    function removeSite(siteToRemove) {
        browser.storage.local.get(['customBlockedSites', 'blockedSites']).then((res) => {
            let sites = res.customBlockedSites || res.blockedSites || [];
            sites = sites.filter(site => site !== siteToRemove);
            browser.storage.local.set({ customBlockedSites: sites }).then(() => {
                renderList(sites, siteList, removeSite);
            });
        });
    }

    function removeException(siteToRemove) {
        browser.storage.local.get(['exceptionSites']).then((res) => {
            let sites = res.exceptionSites || [];
            sites = sites.filter(site => site !== siteToRemove);
            browser.storage.local.set({ exceptionSites: sites }).then(() => {
                renderList(sites, excList, removeException);
            });
        });
    }
});
