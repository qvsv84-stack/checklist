/* W3DLoader — lazy load Three.js UMD */
(function(){
  "use strict";
  if (window.W3DLoader) return;

  const V = '0.147.0';
  const CDN = 'https://cdn.jsdelivr.net/npm/three@' + V + '/build/three.min.js';
  let _promise = null;

  function inject(src){
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => res();
      s.onerror = () => rej(new Error('Load fail: ' + src));
      document.head.appendChild(s);
    });
  }

  async function loadThree(){
    if (window.THREE) return window.THREE;
    if (_promise) return _promise;
    _promise = inject(CDN).then(() => {
      if (!window.THREE) throw new Error('THREE missing');
      console.log('[W3D] Three.js r' + window.THREE.REVISION + ' ✓');
      return window.THREE;
    });
    return _promise;
  }

  window.W3DLoader = { loadThree };
})();
