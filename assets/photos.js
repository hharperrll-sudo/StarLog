/* ==========================================================================
   星练 Starlog · 照片侧库（SL.Photos）
   负责：照片压缩、IndexedDB / localStorage 之外的独立键、备份打包与清理
   被谁用：记录页、当天页、设置页

   设计：
   - 主文档只存 photoIds，照片本体放 starlog.photos.v1；
   - 单张压到长边 1000px、JPEG q0.78，软上限 500KB；
   - 所有写操作先读旧 map，失败时不覆盖旧照片；
   - 不依赖后端、不依赖 fetch，file:// 下可用。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const KEY = 'starlog.photos.v1';
  const MAX_PHOTO_BYTES = 500 * 1024;
  const MAX_TOTAL_BYTES = 3.2 * 1024 * 1024;
  const MAX_PHOTOS = 60;
  const MAX_EDGE = 1000;
  const QUALITY = 0.78;
  const DATA_RE = /^data:image\/(?:jpeg|jpg|png|webp);base64,/i;

  function dataBytes(data) {
    if (typeof data !== 'string') return 0;
    const comma = data.indexOf(',');
    if (comma < 0) return 0;
    return Math.ceil((data.length - comma - 1) * 0.75);
  }

  function makeId() {
    return 'ph_' + Date.now() + '_' + Math.random().toString(16).slice(2, 7);
  }

  function isQuota(err) {
    return (
      err &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22 ||
        err.code === 1014)
    );
  }

  function storage() {
    try {
      return window.localStorage || null;
    } catch (err) {
      return null;
    }
  }

  function readMap() {
    const store = storage();
    if (!store) return {};
    let raw = null;
    try {
      raw = store.getItem(KEY);
    } catch (err) {
      return {};
    }
    if (!raw) return {};
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return {};
    }
    return sanitize(parsed);
  }

  function sanitize(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (id) {
      const key = String(id || '').trim();
      const data = raw[id];
      if (!key || typeof data !== 'string' || !DATA_RE.test(data)) return;
      out[key] = data;
    });
    return out;
  }

  function writeMap(map) {
    const store = storage();
    if (!store) throw new Error('浏览器不允许本地保存，照片没有存下来');
    const text = JSON.stringify(map);
    try {
      store.setItem(KEY, text);
      if (store.getItem(KEY) !== text) throw new Error('写入后回读不一致');
    } catch (err) {
      if (isQuota(err)) throw new Error('本地空间不足，先删几张照片或导出备份');
      throw new Error('照片没有存下来：' + (err && err.message ? err.message : err));
    }
    return map;
  }

  function statsOf(map) {
    const keys = Object.keys(map);
    return {
      count: keys.length,
      bytes: keys.reduce(function (sum, id) {
        return sum + dataBytes(map[id]);
      }, 0),
      maxBytes: MAX_TOTAL_BYTES,
      maxPhotos: MAX_PHOTOS,
    };
  }

  function loaded(file) {
    if (!file) return Promise.reject(new Error('没有选择文件'));
    if (!/^image\//.test(file.type || '')) {
      return Promise.reject(new Error('只能选图片（JPG / PNG / WebP）'));
    }
    if (typeof createImageBitmap === 'function') {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).then(
        function (bitmap) {
          return { source: bitmap, width: bitmap.width, height: bitmap.height, revoke: function () { bitmap.close && bitmap.close(); } };
        },
        function () {
          return loadImageElement(file);
        }
      );
    }
    return loadImageElement(file);
  }

  function loadImageElement(file) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        resolve({
          source: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          revoke: function () { URL.revokeObjectURL(url); },
        });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('这张图读不出来，换一张试试'));
      };
      img.src = url;
    });
  }

  function canvasToData(source, width, height, edge, quality) {
    const scale = Math.min(1, edge / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器不支持图片处理');
    /* 透明 PNG 转 JPEG 时给白底，避免透明区域变成黑色 */
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(
          function (blob) {
            if (!blob) {
              reject(new Error('图片压缩失败'));
              return;
            }
            const reader = new FileReader();
            reader.onload = function () { resolve(String(reader.result || '')); };
            reader.onerror = function () { reject(new Error('图片读取失败')); };
            reader.readAsDataURL(blob);
          },
          'image/jpeg',
          quality
        );
      } else {
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch (err) {
          reject(new Error('图片压缩失败'));
        }
      }
    });
  }

  function compress(file) {
    return loaded(file).then(function (info) {
      const steps = [
        { edge: MAX_EDGE, quality: QUALITY },
        { edge: 800, quality: 0.7 },
        { edge: 640, quality: 0.6 },
      ];
      let index = 0;
      function attempt() {
        const step = steps[index];
        return canvasToData(info.source, info.width, info.height, step.edge, step.quality).then(function (data) {
          if (dataBytes(data) <= MAX_PHOTO_BYTES) return data;
          index += 1;
          if (index >= steps.length) throw new Error('这张照片压到 500KB 还是太大，换一张小一点的吧');
          return attempt();
        });
      }
      return attempt().then(
        function (data) {
          info.revoke();
          return data;
        },
        function (err) {
          info.revoke();
          throw err;
        }
      );
    });
  }

  function put(file) {
    return compress(file).then(function (data) {
      const map = readMap();
      const before = statsOf(map);
      if (before.count >= MAX_PHOTOS) {
        throw new Error('最多留 ' + MAX_PHOTOS + ' 张照片，先删几张再添加');
      }
      const bytes = dataBytes(data);
      if (before.bytes + bytes > MAX_TOTAL_BYTES) {
        throw new Error('照片总空间快满了，先删几张或导出备份');
      }
      const id = makeId();
      map[id] = data;
      writeMap(map);
      return id;
    });
  }

  function get(id) {
    const key = String(id || '').trim();
    if (!key) return null;
    return readMap()[key] || null;
  }

  function getMany(ids) {
    const map = readMap();
    const out = {};
    (Array.isArray(ids) ? ids : []).forEach(function (id) {
      if (map[id]) out[id] = map[id];
    });
    return out;
  }

  function remove(id) {
    const key = String(id || '').trim();
    if (!key) return false;
    const map = readMap();
    if (!map[key]) return false;
    delete map[key];
    writeMap(map);
    return true;
  }

  function removeMany(ids) {
    const map = readMap();
    let removed = 0;
    (Array.isArray(ids) ? ids : []).forEach(function (id) {
      if (map[id]) {
        delete map[id];
        removed += 1;
      }
    });
    if (removed) writeMap(map);
    return removed;
  }

  function clearAll() {
    const store = storage();
    if (!store) return false;
    try {
      store.removeItem(KEY);
      return true;
    } catch (err) {
      return false;
    }
  }

  function exportMap() {
    return readMap();
  }

  function replaceMap(raw) {
    const map = sanitize(raw);
    const info = statsOf(map);
    if (info.bytes > MAX_TOTAL_BYTES) {
      throw new Error('备份里的照片超过 ' + Math.round(MAX_TOTAL_BYTES / 1024 / 1024) + 'MB，先清理一部分再恢复');
    }
    writeMap(map);
    return map;
  }

  function mergeMap(raw) {
    const incoming = sanitize(raw);
    const map = readMap();
    Object.keys(incoming).forEach(function (id) {
      if (!map[id]) map[id] = incoming[id];
    });
    const info = statsOf(map);
    if (info.bytes > MAX_TOTAL_BYTES) {
      throw new Error('合入照片后会超过 ' + Math.round(MAX_TOTAL_BYTES / 1024 / 1024) + 'MB，先清理一部分再恢复');
    }
    writeMap(map);
    return { map: map, added: Object.keys(incoming).length };
  }

  function init() {
    /* 触发一次读取，早一点发现浏览器禁用了存储 */
    return readMap();
  }

  SL.Photos = {
    KEY: KEY,
    MAX_PHOTO_BYTES: MAX_PHOTO_BYTES,
    MAX_TOTAL_BYTES: MAX_TOTAL_BYTES,
    MAX_PHOTOS: MAX_PHOTOS,
    init: init,
    get: get,
    getMany: getMany,
    put: put,
    remove: remove,
    removeMany: removeMany,
    clearAll: clearAll,
    stats: function () { return statsOf(readMap()); },
    exportMap: exportMap,
    replaceMap: replaceMap,
    mergeMap: mergeMap,
    _sanitize: sanitize,
    _dataBytes: dataBytes,
  };
})();
