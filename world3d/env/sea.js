/* Sea — animated plane, fade về horizon color để khớp sky */
(function(){
  "use strict";
  if (window.W3DSea) return;

  window.W3DSea = function(){
    let mesh = null;

    return {
      get object(){ return mesh; },
      init(scene){
        const THREE = window.THREE;
        const geo = new THREE.PlaneGeometry(1200, 1200, 64, 64);
        geo.rotateX(-Math.PI / 2);

        // Precompute sky horizon colors (match sky.js)
        const dayBottom = new THREE.Color(0xffd8a8);
        const dayTop = new THREE.Color(0x4a90e2);
        const nightBottom = new THREE.Color(0x2a3a5e);
        const nightTop = new THREE.Color(0x0a1a3e);
        const dayHorizon = dayBottom.clone().lerp(dayTop, 0.3);
        const nightHorizon = nightBottom.clone().lerp(nightTop, 0.3);

        const mat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uDayHorizon: { value: dayHorizon },
            uNightHorizon: { value: nightHorizon }
          },
          vertexShader: `
            uniform float uTime;
            varying vec3 vWorldPos;
            varying float vWave;
            void main(){
              vec4 wp = modelMatrix * vec4(position, 1.0);
              float w1 = sin(wp.x * 0.06 + uTime * 1.2) * 0.7;
              float w2 = sin(wp.z * 0.09 + uTime * 0.9) * 0.45;
              float w3 = sin((wp.x + wp.z) * 0.04 + uTime * 1.5) * 0.35;
              float total = w1 + w2 + w3;
              wp.y += total;
              vWorldPos = wp.xyz;
              vWave = total;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform float uTime;
            uniform vec3 uDayHorizon;
            uniform vec3 uNightHorizon;
            varying vec3 vWorldPos;
            varying float vWave;
            void main(){
              float dayFactor = smoothstep(15.0, -15.0, vWorldPos.x);

              vec3 daySea = mix(vec3(0.10, 0.40, 0.70), vec3(0.22, 0.55, 0.85), vWave * 0.5 + 0.5);
              vec3 nightSea = mix(vec3(0.02, 0.06, 0.18), vec3(0.06, 0.12, 0.28), vWave * 0.5 + 0.5);
              vec3 col = mix(nightSea, daySea, dayFactor);

              // Wave sparkle
              float sparkle = pow(max(0.0, vWave * 0.5 + 0.5), 8.0) * 0.4;
              col += vec3(0.85, 0.95, 1.0) * sparkle * dayFactor;

              // Distance fade to sky horizon
              float dist = length(vWorldPos.xz);
              float fade = smoothstep(180.0, 480.0, dist);
              vec3 horizCol = mix(uNightHorizon, uDayHorizon, dayFactor);
              col = mix(col, horizCol, fade);

              gl_FragColor = vec4(col, 1.0);
            }
          `
        });

        mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = 0;
      },
      update(dt, t){
        if (mesh && mesh.material) mesh.material.uniforms.uTime.value = t;
      },
      dispose(){
        if (mesh){
          if (mesh.geometry) mesh.geometry.dispose();
          if (mesh.material) mesh.material.dispose();
        }
        mesh = null;
      }
    };
  };
})();
