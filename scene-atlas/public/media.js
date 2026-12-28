const DB = 'scene-atlas-media';
function openDB() {
  return new Promise((resolve,reject) => {
    const req = indexedDB.open(DB,1);
    req.onupgradeneeded = () => req.result.createObjectStore('clips',{keyPath:'id'});
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('数据库被其他页面占用'));
  });
}
async function transaction(mode,operation) {
  const db = await openDB();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('clips',mode);
    const req = operation(tx.objectStore('clips'));
    let result;
    req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || req.error || Error('本地存储失败')); };
  });
}
export const listClips = () => transaction('readonly',s => s.getAll());
export const putClip = clip => transaction('readwrite',s => s.put(clip));
export const deleteClip = id => transaction('readwrite',s => s.delete(id));
export function timeLabel(seconds) {
  const s = Math.max(0,Math.floor(Number(seconds) || 0));
  return String(Math.floor(s/60)).padStart(2,'0') + ':' + String(s%60).padStart(2,'0');
}
export function captureFrame(video,seconds) {
  return new Promise((resolve,reject) => {
    const finish = () => {
      clearTimeout(timer); video.removeEventListener('seeked',finish); video.removeEventListener('error',fail);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(640,video.videoWidth);
        canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
        if (!canvas.width || !canvas.height) throw Error('无法读取视频画面');
        canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
        resolve(canvas.toDataURL('image/jpeg',0.8));
      } catch(e) { reject(e); }
    };
    const fail = () => { clearTimeout(timer); video.removeEventListener('seeked',finish); reject(Error('视频解码失败')); };
    const timer = setTimeout(fail,10000);
    video.addEventListener('error',fail,{once:true});
    if (Math.abs(video.currentTime-seconds) < 0.02 && video.readyState >= 2) finish();
    else { video.addEventListener('seeked',finish,{once:true}); video.currentTime = seconds; }
  });
}
