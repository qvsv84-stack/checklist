/* Sky — split: -X = day (ấm), +X = night (lạnh). Sun + Moon 2 phía. */
(function(){
  "use strict";
  if (window.W3DSky) return;

  window.W3DSky = function(){
    let mesh = null;

    return {
      get object(){ return mesh; },
      init(scene){
        const THREE = window.THREE;
        const geo = new THREE.SphereGeometry(500, 32, 24);

        const mat = new THREE.ShaderMaterial({
          side: THREE.BackSide, depthWrite: false,
          uniforms: {
            uDayTop:      { value: new THREE.Color(0x4a90e2) },
            uDayBottom:   { value: new THREE.Color(0xffd8a8) },
            uNightTop:    { value: new THREE.Color(0x0a1a3e) },
            uNightBottom: { value: new THREE.Color(0x2a3a5e) }
          },
          vertexShader: `
            varying vec3 vDir;
            void main(){
              vDir = normalize(position);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform vec3 uDayTop, uDayBottom, uNightTop, uNightBottom;
            varying vec3 vDir;
            void main(){
              // Day when x < 0, night when x > 0
              float dayFactor = smoothstep(0.12, -0.12, vDir.x);
              float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
              float zenith = smoothstep(0.3, 1.0, h);

              vec3 dayCol = mix(uDayBottom, uDayTop, zenith);
              vec3 nightCol = mix(uNightBottom, uNightTop, zenith);
              vec3 col = mix(nightCol, dayCol, dayFactor);

              // Warm glow at day horizon
              float glow = pow(1.0 - abs(vDir.y), 4.0) * 0.28;
              col += vec3(1.0, 0.82, 0.55) * glow * dayFactor;

              gl_FragColor = vec4(col, 1.0);
            }
          `
        });

        mesh = new THREE.Mesh(geo, mat);

        // Sun (day side -X)
        const sun = new THREE.Mesh(
          new THREE.SphereGeometry(16, 24, 24),
          new THREE.MeshBasicMaterial({ color: 0xfff4b0 })
        );
        sun.position.set(-220, 130, -140);
        mesh.add(sun);

        const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
          color: 0xffd060, transparent: true, opacity: 0.55,
          blending: THREE.AdditiveBlending, depthWrite: false
        }));
        sunGlow.scale.set(90, 90, 1);
        sunGlow.position.copy(sun.position);
        mesh.add(sunGlow);

        // Moon (night side +X)
        const moon = new THREE.Mesh(
          new THREE.SphereGeometry(11, 24, 24),
          new THREE.MeshBasicMaterial({ color: 0xf0f0f0 })
        );
        moon.position.set(220, 150, -140);
        mesh.add(moon);

        const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
          color: 0xb8ccf0, transparent: true, opacity: 0.5,
          blending: THREE.AdditiveBlending, depthWrite: false
        }));
        moonGlow.scale.set(70, 70, 1);
        moonGlow.position.copy(moon.position);
        mesh.add(moonGlow);
      },
      update(){},
      dispose(){
        if (mesh){
          mesh.traverse(o => {
            if (o.geometry) o.geometry.dispose();
            if (o.material){
              if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
              else o.material.dispose();
            }
          });
        }
        mesh = null;
      }
    };
  };
})();
