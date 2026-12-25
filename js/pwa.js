if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
let deferred;
const banner = document.getElementById('install'), btn = document.getElementById('installBtn');
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; banner.hidden = false; });
btn.onclick = async () => {
  if (!deferred) return;
  deferred.prompt();
  console.log('Install:', (await deferred.userChoice).outcome);
  deferred = null; banner.hidden = true;
};
addEventListener('appinstalled', () => banner.hidden = true);
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone) document.getElementById('ios').hidden = false;
