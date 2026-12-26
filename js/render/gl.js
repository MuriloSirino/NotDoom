// Camada mínima sobre WebGL 2: só o que o jogo usa. Cada recurso sabe se recriar,
// porque o sistema pode descartar o contexto com o app em segundo plano.
export function createGL(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL 2 indisponível');
  const resources = [];
  const register = (build) => { build(); resources.push(build); };

  function setup() {
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL);
  }
  setup();
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { setup(); resources.forEach((build) => build()); });

  function texture({ data, size }, repeat) {
    const t = {};
    register(() => {
      t.id = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t.id);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer, data.byteOffset, data.length));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, repeat ? gl.NEAREST_MIPMAP_LINEAR : gl.NEAREST);
      const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      if (repeat) gl.generateMipmap(gl.TEXTURE_2D);
    });
    return t;
  }

  // Os nomes de atributo têm posição fixa, para qualquer malha servir a qualquer programa.
  const SLOTS = ['position', 'uv', 'aLight', 'normal', 'aPos', 'aSize', 'aTint'];

  function program(vertex, fragment) {
    const p = {};
    register(() => {
      p.id = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, `precision highp float;\n${source}`);
        gl.compileShader(shader);
        gl.attachShader(p.id, shader);
      }
      SLOTS.forEach((name, i) => gl.bindAttribLocation(p.id, i, name));
      gl.linkProgram(p.id);
      if (!gl.getProgramParameter(p.id, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getAttachedShaders(p.id).map((s) => gl.getShaderInfoLog(s)).join('\n'));
      }
      p.uniforms = {};
      const count = gl.getProgramParameter(p.id, gl.ACTIVE_UNIFORMS) ?? 0;
      for (let i = 0; i < count; i++) {
        const { name, type } = gl.getActiveUniform(p.id, i);
        p.uniforms[name.replace('[0]', '')] = { at: gl.getUniformLocation(p.id, name), type };
      }
    });
    return p;
  }

  // attributes: { nome: { data, size, each } }; each = 1 muda a cada cópia e pode ser atualizado.
  function mesh(attributes, index) {
    const m = { count: index.length, buffers: {} };
    register(() => {
      m.id = gl.createVertexArray();
      gl.bindVertexArray(m.id);
      for (const [name, { data, size, each = 0 }] of Object.entries(attributes)) {
        const slot = SLOTS.indexOf(name);
        m.buffers[name] = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[name]);
        gl.bufferData(gl.ARRAY_BUFFER, data, each ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 0, 0);
        gl.vertexAttribDivisor(slot, each);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    });
    m.update = (name, copies) => {
      const { data, size } = attributes[name];
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[name]);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, copies * size);
    };
    return m;
  }

  let current = null;
  function use(p) {
    current = p;
    gl.useProgram(p.id);
  }

  function set(name, value) {
    const u = current.uniforms[name];
    if (!u) return;
    if (u.type === gl.FLOAT) gl.uniform1f(u.at, value);
    else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.at, value);
    else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.at, value);
    else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.at, false, value);
    else if (u.type === gl.SAMPLER_2D) gl.bindTexture(gl.TEXTURE_2D, value.id);
  }

  return {
    texture, program, mesh, use, set,
    draw(m, copies = 0) {
      gl.bindVertexArray(m.id);
      if (copies) gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, copies);
      else gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    },
    resize(w, h) {
      canvas.width = Math.max(1, Math.floor(w));
      canvas.height = Math.max(1, Math.floor(h));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    clear([r, g, b]) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(r, g, b, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    // Desenho por cima de tudo, com ou sem soma de luz.
    overlay(on, additive = false) {
      gl[on ? 'disable' : 'enable'](gl.DEPTH_TEST);
      gl[on ? 'disable' : 'enable'](gl.CULL_FACE);
      gl[additive ? 'enable' : 'disable'](gl.BLEND);
      if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    },
  };
}

export function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}

// Câmera na posição dada, virada em torno do eixo vertical e inclinada para o lado.
export function viewMatrix(x, y, z, yaw, roll) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const a = [c * cr, sr, -s * cr];
  const b = [-c * sr, cr, s * sr];
  const d = [s, 0, c];
  const t = (v) => -(v[0] * x + v[1] * y + v[2] * z);
  return new Float32Array([a[0], b[0], d[0], 0, a[1], b[1], d[1], 0, a[2], b[2], d[2], 0, t(a), t(b), t(d), 1]);
}
