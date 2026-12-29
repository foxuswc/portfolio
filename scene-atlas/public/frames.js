import {captureFrame} from './media.js';
export function frameTimes(start,end,count=4) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || count < 2 || count > 5) throw Error('片段范围无效');
  const span = end-start;
  return Array.from({length:count},(_,i) => start + span * (0.05 + 0.9*i/(count-1)));
}
export async function sampleFrames(url,start,end) {
  const times = frameTimes(start,end);
  const video = document.createElement('video');
  video.preload='auto'; video.muted=true; video.playsInline=true;
  try {
    await new Promise((resolve,reject) => {
      const timer=setTimeout(()=>reject(Error('视频加载超时')),12000);
      video.onloadeddata=()=>{clearTimeout(timer);resolve();};
      video.onerror=()=>{clearTimeout(timer);reject(Error('无法解码视频'));};
      video.src=url;
    });
    const frames=[];
    for (const time of times) {
      const image=await captureFrame(video,time);
      if (image.length > 300000) throw Error('画面过大，请使用较低分辨率视频');
      frames.push({time,image});
    }
    return frames;
  } finally {video.pause();video.removeAttribute('src');video.load();}
}
