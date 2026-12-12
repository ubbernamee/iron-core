export interface DecodedSculpture {
  positions: Float32Array;
  normals: Float32Array;
  muscles: Uint8Array;
  ao: Float32Array;
  indices: Uint16Array;
  numVerts: number;
}

let cachedSculpturePromise: Promise<DecodedSculpture> | null = null;

export function resetSculptureCache(): void {
  cachedSculpturePromise = null;
}

async function fetchSculptureBuffer(): Promise<ArrayBuffer> {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const candidates = [
    `${normalizedBase}models/athlete-sculpture.bin?v=3`,
    '/models/athlete-sculpture.bin?v=3',
    './models/athlete-sculpture.bin',
  ];

  let lastErr: unknown = new Error('Model fetch failed');
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'default' });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength >= 16) {
        const magic = new Uint32Array(buf, 0, 1)[0];
        if (magic === 0x49433344) return buf;
      }
      lastErr = new Error('Invalid binary header');
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export function loadAthleteSculpture(): Promise<DecodedSculpture> {
  if (cachedSculpturePromise) return cachedSculpturePromise;

  cachedSculpturePromise = fetchSculptureBuffer()
    .then((buf) => {
      const header = new Uint32Array(buf, 0, 4);
      if (header[0] !== 0x49433344) throw new Error('Invalid sculpture binary');
      const numVerts = header[1];
      const numFaces = header[2];
      const flags = header[3];

      let offset = 16;
      const posQ = new Int16Array(buf, offset, numVerts * 3);
      offset += numVerts * 3 * 2;
      const nrmQ = new Int8Array(buf, offset, numVerts * 3);
      offset += numVerts * 3;
      const muscles = new Uint8Array(buf, offset, numVerts * 4);
      offset += numVerts * 4;
      const ao = new Float32Array(numVerts);
      if ((flags & 1) !== 0) {
        const aoBytes = new Uint8Array(buf, offset, numVerts);
        offset += numVerts;
        for (let i = 0; i < numVerts; i++) {
          ao[i] = (aoBytes[i] / 255) * 1.1;
        }
      } else {
        ao.fill(1.0);
      }
      const indices = new Uint16Array(buf, offset, numFaces * 3);

      const positions = new Float32Array(numVerts * 3);
      const posScale = 1.2 / 32767;
      for (let i = 0; i < posQ.length; i++) {
        positions[i] = posQ[i] * posScale;
      }

      const normals = new Float32Array(numVerts * 3);
      const nrmScale = 1 / 127;
      for (let i = 0; i < nrmQ.length; i++) {
        normals[i] = nrmQ[i] * nrmScale;
      }

      return {
        positions,
        normals,
        muscles: new Uint8Array(muscles),
        ao,
        indices: new Uint16Array(indices),
        numVerts,
      };
    })
    .catch((err) => {
      cachedSculpturePromise = null;
      throw err;
    });

  return cachedSculpturePromise;
}
