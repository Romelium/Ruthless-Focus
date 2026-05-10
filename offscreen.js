chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action === 'offscreenPlayAudio') {
        let audio = new Audio(chrome.runtime.getURL('blocked.mp3'));
        audio.loop = false;
        audio.play().catch(console.error);
    }
});
