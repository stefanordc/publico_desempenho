import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const db=createClient('https://lxggztyjninjgqftybsm.supabase.co','sb_publishable_GRAtXExUZ1pT16zp6f9n6Q_4hWuteww');
const $=s=>document.querySelector(s), content=$('#content'), fmt=(n,d=0)=>Number(n).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}), pct=n=>fmt(n,2)+'%', esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const coreTables=['campeonatos','clubes','estadios','jogos'];
const extendedTables=['jogadores','jogo_jogadores','jogo_gols','jogo_assistencias','jogo_gol_eventos','estadio_clubes','jogador_vinculos'];
const futureTables=['campeonato_fases','jogos_futuros'];
const tables=[...coreTables,...extendedTables,...futureTables];
const CAMP_FORMATS=[{value:'mata_mata',label:'Mata-mata'},{value:'pontos_corridos',label:'Pontos corridos'},{value:'misto',label:'Misto'}];
const CAMP_SEASON_FORMATS=[{value:'europeu',label:'Europeu (2026/2027)'},{value:'latino',label:'Latino (2026)'}];
const CAMP_LINEUP_MODES=[{value:'todos',label:'Todos os times'},{value:'com_elenco',label:'Somente clubes com elenco cadastrado'}];
function normalizeCampFormat(formato){
  if(formato==='mata_mata'||formato==='pontos_corridos'||formato==='misto')return formato;
  if(formato==='fases')return 'misto';
  return 'pontos_corridos';
}
function campSupportsPhases(campOrFormat){
  const f=typeof campOrFormat==='string'?campOrFormat:campOrFormat?.formato;
  return f==='mata_mata'||f==='misto'||f==='fases';
}
function resolveCampObj(campOrId){
  if(!campOrId)return null;
  if(typeof campOrId==='object')return campOrId;
  return get('campeonatos',campOrId);
}
function campSeasonFormat(campOrId){
  const camp=resolveCampObj(campOrId);
  if(camp?.formato_temporada==='latino'||camp?.formato_temporada==='europeu')return camp.formato_temporada;
  const pais=typeof campOrId==='string'&&!camp?campOrId:(camp?.pais||'');
  return isCalendarYearCountry(pais)?'latino':'europeu';
}
function campSeasonFormatLabel(campOrId){
  return campSeasonFormat(campOrId)==='latino'?'Latino (2026)':'Europeu (2026/2027)';
}
function campLineupMode(campOrId){
  const camp=resolveCampObj(campOrId);
  return camp?.escalacao_modo==='com_elenco'?'com_elenco':'todos';
}
function campOnlySquadLineups(campOrId){
  return campLineupMode(campOrId)==='com_elenco';
}
function campLineupModeLabel(campOrId){
  return campOnlySquadLineups(campOrId)?'Somente com elenco':'Todos os times';
}
function clubHasRegisteredSquad(clubId){
  if(!clubId)return false;
  return (data.jogadores||[]).some(p=>p.clube_id===clubId&&p.posicao!=='Técnico');
}
function sideRequiresLineup(campOrId,clubId){
  if(!clubId)return false;
  if(!campOnlySquadLineups(campOrId))return true;
  return clubHasRegisteredSquad(clubId);
}
function campAllowsUnregisteredClub(campOrFormat){
  if(campOrFormat&&typeof campOrFormat==='object'&&campOnlySquadLineups(campOrFormat))return true;
  const f=typeof campOrFormat==='string'?campOrFormat:campOrFormat?.formato;
  return f==='mata_mata'||f==='misto';
}
function classifyTiebreakerCriterion(text){
  const n=normalizeText(text);
  const twoClubsOnly=/(?:somente|apenas|so)\b.*(?:dois|2)\s*(?:clubes|times|equipes)|empate\s+entre\s+(?:dois|2)/.test(n);
  if(/confronto\s*direto|head[\s-]*to[\s-]*head|\bh2h\b/.test(n)){
    if(/saldo/.test(n))return {kind:'h2h_saldo',twoClubsOnly,supported:true};
    if(/(fora|visitante)/.test(n)&&/gol/.test(n))return {kind:'h2h_gols_fora',twoClubsOnly,supported:true};
    if(/gol/.test(n)&&!/(sofrid|contra)/.test(n))return {kind:'h2h_gols_marcados',twoClubsOnly,supported:true};
    if(/ponto/.test(n))return {kind:'h2h_pontos',twoClubsOnly,supported:true};
    return {kind:'h2h',twoClubsOnly,supported:true};
  }
  if(/vitoria/.test(n)&&/(fora|visitante)/.test(n))return {kind:'vitorias_fora',twoClubsOnly:false,supported:true};
  if(/vitoria/.test(n))return {kind:'vitorias',twoClubsOnly:false,supported:true};
  if(/saldo/.test(n))return {kind:'saldo_gols',twoClubsOnly:false,supported:true};
  if(/gol/.test(n)&&/(fora|visitante)/.test(n)&&!/(sofrid|contra)/.test(n))return {kind:'gols_fora',twoClubsOnly:false,supported:true};
  if((/gol/.test(n)&&/(sofrid|contra)/.test(n))||/melhor\s+defesa/.test(n))return {kind:'gols_sofridos',twoClubsOnly:false,supported:true};
  if(/gol/.test(n)&&/(marcad|pro|a\s+favor|maior|mais)/.test(n))return {kind:'gols_marcados',twoClubsOnly:false,supported:true};
  if(/derrota/.test(n)&&/(menor|menos)/.test(n))return {kind:'menos_derrotas',twoClubsOnly:false,supported:true};
  if(/clean\s*sheet|sem\s+sofrer\s+gol/.test(n))return {kind:'clean_sheets',twoClubsOnly:false,supported:true};
  if(/vermelh/.test(n))return {kind:'cartoes_vermelhos',twoClubsOnly:false,supported:false};
  if(/amarel/.test(n))return {kind:'cartoes_amarelos',twoClubsOnly:false,supported:false};
  if(/sorteio|playoff|jogo\s*extra/.test(n))return {kind:'sorteio',twoClubsOnly:false,supported:false};
  return {kind:'outro',twoClubsOnly:false,supported:false};
}
function parseTiebreakersText(raw){
  const lines=String(raw??'').replace(/\r\n?/g,'\n').split('\n').map(l=>l.trim()).filter(Boolean);
  if(!lines.length)return {ok:true,rules:[]};
  const rules=[];
  const seenOrders=new Set();
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const parts=line.includes(';')?line.split(';'):line.includes('\t')?line.split('\t'):null;
    if(!parts||parts.length<2){
      return {ok:false,error:`Linha ${i+1} inválida: "${line}". Use o formato ordem;criterio (ex.: 1;Maior número de vitórias).`};
    }
    const col0=parts[0].trim();
    const col1=parts.slice(1).join(';').trim();
    if(i===0&&/^ordem$/i.test(normalizeText(col0))&&/^criteri/.test(normalizeText(col1)))continue;
    const ordem=Number(col0);
    if(!Number.isInteger(ordem)||ordem<1){
      return {ok:false,error:`Linha ${i+1}: ordem inválida "${col0}". Informe um número inteiro a partir de 1.`};
    }
    if(!col1){
      return {ok:false,error:`Linha ${i+1}: informe a descrição do critério após o ponto e vírgula.`};
    }
    if(seenOrders.has(ordem)){
      return {ok:false,error:`Ordem ${ordem} repetida nas regras de desempate.`};
    }
    seenOrders.add(ordem);
    rules.push({ordem,criterio:col1,...classifyTiebreakerCriterion(col1)});
  }
  rules.sort((a,b)=>a.ordem-b.ordem);
  return {ok:true,rules};
}
function normalizeCampTiebreakers(camp){
  let raw=camp?.criterios_desempate;
  if(typeof raw==='string'){try{raw=JSON.parse(raw)}catch{raw=[]}}
  if(!Array.isArray(raw)||!raw.length)return [];
  return raw
    .filter(r=>r&&r.criterio)
    .map((r,idx)=>({ordem:Number.isInteger(Number(r.ordem))?Number(r.ordem):idx+1,criterio:String(r.criterio).trim(),...classifyTiebreakerCriterion(r.criterio)}))
    .sort((a,b)=>a.ordem-b.ordem);
}
function formatTiebreakersText(rules){
  if(!rules?.length)return '';
  return ['ordem;criterio',...rules.map(r=>`${r.ordem};${r.criterio}`)].join('\n');
}
const FORMATIONS=['4-3-3','4-2-3-1','4-4-2','3-4-3','3-5-2','3-4-1-2','3-4-2-1','4-1-4-1','4-3-1-2','4-3-2-1','4-4-1-1','4-2-2-2','4-1-2-1-2','4-5-1','5-3-2','5-4-1'];
const MAX_SUBS=20;
const PLAYER_POSITIONS=['Goleiro','Lateral-Direito','Lateral-Esquerdo','Zagueiro','Volante','Meia','Atacante','Técnico'];
function positionSelect(value=''){return `<label>Posição<select name="posicao" required><option value="">Selecione...</option>${PLAYER_POSITIONS.map(pos=>`<option value="${esc(pos)}" ${value===pos?'selected':''}>${esc(pos)}</option>`).join('')}</select></label>`}
function shirtNumberField(value=''){return `<label>Número da camisa<input name="numero_camisa" type="number" min="1" max="999" step="1" value="${esc(value??'')}" placeholder="Ex.: 10"></label>`}
function quickPasteMarkup({multi=false}={}){
  if(multi){
    return `<div class="quick-import"><label class="quick-import-label" for="quick-player-paste">Colar dados dos jogadores (um ou vários, um por linha — cabeçalho e coluna # opcionais, foto na última coluna)</label><div class="quick-import-row quick-import-row-multi"><textarea id="quick-player-paste" rows="4" data-quick-paste autocomplete="off" placeholder="Cole a tabela ou linhas dos jogadores (cabeçalho opcional, coluna # aceita e URL da foto no final)&#10;Ex.: 1&#9;Guido Herrera&#9;Guido Gabriel Herrera&#9;Goleiro&#9;29/02/1992&#9;Argentina&#9;1.400.000&#9;17&#9;https://..."></textarea><button type="button" class="secondary" data-process-paste>Processar</button></div><div class="batch-progress" data-batch-progress hidden></div></div>`;
  }
  return `<div class="quick-import"><label class="quick-import-label" for="quick-player-paste">Colar linha de dados do jogador</label><div class="quick-import-row"><input id="quick-player-paste" type="text" data-quick-paste autocomplete="off" placeholder="Ex.: 1    Guido Herrera    Guido Gabriel Herrera    Goleiro    29/02/1992    Argentina    1.400.000    17    https://..."><button type="button" class="secondary" data-process-paste>Processar</button></div></div>`;
}
function splitPlayerPasteLines(raw){
  return String(raw??'').replace(/\r\n?/g,'\n').split('\n').filter(line=>line.trim().length>0);
}
function extractPhotoUrl(raw){
  const m=String(raw??'').match(/https?:\/\/[^\s<>"'|)\]]+/i);
  return m?m[0].replace(/[.,;]+$/,''):'';
}
function normalizePlayerKey(s){
  return normalizeText(s)
    .replace(/ø/g,'o').replace(/đ/g,'d').replace(/ł/g,'l').replace(/ß/g,'ss').replace(/ı/g,'i').replace(/æ/g,'ae').replace(/œ/g,'oe')
    .replace(/[^a-z0-9]+/g,' ')
    .trim();
}
function normalizeExactPopularName(s){
  return String(s??'')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/ø/gi,'o').replace(/đ/gi,'d').replace(/ł/gi,'l').replace(/ß/g,'ss').replace(/ı/g,'i').replace(/İ/g,'i').replace(/æ/gi,'ae').replace(/œ/gi,'oe')
    .trim()
    .replace(/\s+/g,' ')
    .toLowerCase();
}
function hasTokenSequence(haystack,needle){
  return Boolean(haystack&&needle&&` ${haystack} `.includes(` ${needle} `));
}
function sharesMeaningfulToken(a,b){
  if(!a||!b)return false;
  const setA=new Set(a.split(' ').filter(t=>t.length>=3));
  return b.split(' ').some(t=>t.length>=3&&setA.has(t));
}
async function decodeImageBlob(blob){
  try{
    const bitmap=await createImageBitmap(blob);
    return {src:bitmap,w:bitmap.width,h:bitmap.height,close:()=>bitmap.close()};
  }catch{
    const objUrl=URL.createObjectURL(blob);
    try{
      const im=await new Promise((resolve,reject)=>{
        const imgEl=new Image();
        imgEl.onload=()=>resolve(imgEl);
        imgEl.onerror=()=>reject(new Error('Falha ao decodificar imagem'));
        imgEl.src=objUrl;
      });
      return {src:im,w:im.naturalWidth||im.width,h:im.naturalHeight||im.height,close:()=>URL.revokeObjectURL(objUrl)};
    }catch(err){
      URL.revokeObjectURL(objUrl);
      throw err;
    }
  }
}
async function imageBlobToWebp(blob,{trimTransparent=false}={}){
  const dec=await decodeImageBlob(blob);
  try{
    const scale=Math.min(1,720/Math.max(dec.w,dec.h));
    const sw=Math.max(1,Math.round(dec.w*scale));
    const sh=Math.max(1,Math.round(dec.h*scale));
    const canvas=document.createElement('canvas');
    canvas.width=sw;
    canvas.height=sh;
    const ctx=canvas.getContext('2d',{willReadFrequently:trimTransparent});
    ctx.drawImage(dec.src,0,0,sw,sh);
    if(trimTransparent){
      const d=ctx.getImageData(0,0,sw,sh).data;
      let minX=sw,minY=sh,maxX=-1,maxY=-1;
      for(let y=0;y<sh;y++){
        for(let x=0;x<sw;x++){
          if(d[(y*sw+x)*4+3]>5){
            if(x<minX)minX=x;
            if(x>maxX)maxX=x;
            if(y<minY)minY=y;
            if(y>maxY)maxY=y;
          }
        }
      }
      if(maxX>=minX&&maxY>=minY&&(minX>2||minY>2||maxX<sw-3||maxY<sh-3)){
        const bw=maxX-minX+1, bh=maxY-minY+1;
        const pad=Math.max(2,Math.round(Math.max(bw,bh)*0.02));
        const out=document.createElement('canvas');
        out.width=bw+pad*2;
        out.height=bh+pad*2;
        out.getContext('2d').drawImage(canvas,minX,minY,bw,bh,pad,pad,bw,bh);
        return out.toDataURL('image/webp',.86);
      }
    }
    return canvas.toDataURL('image/webp',.84);
  }finally{dec.close()}
}
const MP_VISION_URL='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const MP_WASM_URL='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MP_SELFIE_MODEL='https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const MP_FACE_MODEL='https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
let playerStickerVisionPromise=null;
let playerStickerQueue=Promise.resolve();
function getPlayerStickerVision(){
  if(!playerStickerVisionPromise){
    playerStickerVisionPromise=(async()=>{
      try{
        const mp=await import(MP_VISION_URL);
        const vision=await mp.FilesetResolver.forVisionTasks(MP_WASM_URL);
        const [segmenter,faceDetector]=await Promise.all([
          mp.ImageSegmenter.createFromOptions(vision,{
            baseOptions:{modelAssetPath:MP_SELFIE_MODEL},
            runningMode:'IMAGE',
            outputConfidenceMasks:true,
            outputCategoryMask:false
          }),
          mp.FaceDetector.createFromOptions(vision,{
            baseOptions:{modelAssetPath:MP_FACE_MODEL},
            runningMode:'IMAGE',
            minDetectionConfidence:0.4
          })
        ]);
        return {segmenter,faceDetector};
      }catch(err){
        console.warn('MediaPipe indisponível; usando recorte local de borda.',err);
        return null;
      }
    })();
  }
  return playerStickerVisionPromise;
}
function hasTransparentBorderRGBA(data,w,h){
  let borderCount=0,borderTrans=0;
  for(let x=0;x<w;x++){
    borderCount+=2;
    if(data[(x)*4+3]<30)borderTrans++;
    if(data[((h-1)*w+x)*4+3]<30)borderTrans++;
  }
  for(let y=0;y<h;y++){
    borderCount+=2;
    if(data[(y*w)*4+3]<30)borderTrans++;
    if(data[(y*w+w-1)*4+3]<30)borderTrans++;
  }
  let totalTrans=0;
  const total=w*h;
  for(let i=3;i<data.length;i+=4)if(data[i]<30)totalTrans++;
  return (borderTrans/Math.max(1,borderCount))>0.35&&(totalTrans/Math.max(1,total))>0.12;
}
function removeSolidBorderBgRGBA(data,w,h){
  // Fallback local quando MediaPipe estiver offline: remove fundo uniforme a partir das bordas
  const corners=[[0,0],[w-1,0],[0,h-1],[w-1,h-1]];
  let br=0,bg=0,bb=0;
  for(const [cx,cy] of corners){
    const o=(cy*w+cx)*4;
    br+=data[o];bg+=data[o+1];bb+=data[o+2];
  }
  br/=4;bg/=4;bb/=4;
  let spread=0;
  for(const [cx,cy] of corners){
    const o=(cy*w+cx)*4;
    spread=Math.max(spread,Math.hypot(data[o]-br,data[o+1]-bg,data[o+2]-bb));
  }
  if(spread>55)return false;
  const visited=new Uint8Array(w*h);
  const q=new Int32Array(w*h);
  let head=0,tail=0;
  const thresh=38;
  const soft=56;
  const push=(x,y)=>{
    const idx=y*w+x;
    if(visited[idx])return;
    const o=idx*4;
    const d=Math.hypot(data[o]-br,data[o+1]-bg,data[o+2]-bb);
    if(d<=thresh){visited[idx]=1;q[tail++]=idx}
  };
  for(let x=0;x<w;x++){push(x,0);push(x,h-1)}
  for(let y=0;y<h;y++){push(0,y);push(w-1,y)}
  while(head<tail){
    const idx=q[head++];
    const x=idx%w,y=(idx-x)/w;
    if(x>0)push(x-1,y);
    if(x+1<w)push(x+1,y);
    if(y>0)push(x,y-1);
    if(y+1<h)push(x,y+1);
  }
  const removedRatio=tail/Math.max(1,w*h);
  if(removedRatio<0.05||removedRatio>0.95)return false;
  for(let i=0;i<w*h;i++){
    if(visited[i]){data[i*4+3]=0;continue}
    const x=i%w,y=(i-x)/w;
    const touchesBg=(x>0&&visited[i-1])||(x+1<w&&visited[i+1])||(y>0&&visited[i-w])||(y+1<h&&visited[i+w]);
    if(touchesBg){
      const o=i*4;
      const d=Math.hypot(data[o]-br,data[o+1]-bg,data[o+2]-bb);
      if(d<soft){
        const t=Math.max(0,Math.min(1,(d-thresh)/(soft-thresh)));
        data[o+3]=Math.round(data[o+3]*t);
      }
    }
  }
  return true;
}
function applyMediaPipePersonMask(imgData,w,h,segmenter,rgbCanvas){
  const res=segmenter.segment(rgbCanvas);
  try{
    const masks=res?.confidenceMasks;
    if(!masks||!masks.length)return false;
    let bestScores=null,bestDiff=-Infinity,bestW=w,bestH=h,bestInvert=false;
    for(const m of masks){
      const arr=m.getAsFloat32Array();
      const mw=m.width||w,mh=m.height||h;
      const sampleMean=(x0,x1,y0,y1)=>{
        let s=0,c=0;
        for(let y=y0;y<y1;y++){
          for(let x=x0;x<x1;x++){s+=arr[y*mw+x];c++}
        }
        return c?s/c:0;
      };
      const cw=Math.max(2,Math.round(mw*0.12)),ch=Math.max(2,Math.round(mh*0.12));
      const cornerMean=(
        sampleMean(0,cw,0,ch)+sampleMean(mw-cw,mw,0,ch)
        +sampleMean(0,cw,mh-ch,mh)+sampleMean(mw-cw,mw,mh-ch,mh)
      )/4;
      const centerMean=sampleMean(Math.round(mw*0.3),Math.round(mw*0.7),Math.round(mh*0.15),Math.round(mh*0.65));
      const diff=centerMean-cornerMean;
      if(Math.abs(diff)>bestDiff){
        bestDiff=Math.abs(diff);
        bestScores=new Float32Array(arr);
        bestW=mw;bestH=mh;
        bestInvert=diff<0;
      }
    }
    if(!bestScores)return false;
    const data=imgData.data;
    let fgPixels=0;
    const lo=0.34,hi=0.68;
    for(let y=0;y<h;y++){
      const sy=Math.min(bestH-1,Math.floor(y*bestH/h));
      for(let x=0;x<w;x++){
        const sx=Math.min(bestW-1,Math.floor(x*bestW/w));
        let v=bestScores[sy*bestW+sx];
        if(bestInvert)v=1-v;
        const t=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));
        const smooth=t*t*(3-2*t);
        const a=Math.round(smooth*255);
        data[(y*w+x)*4+3]=a;
        if(a>25)fgPixels++;
      }
    }
    const fgRatio=fgPixels/Math.max(1,w*h);
    return fgRatio>=0.025&&fgRatio<=0.97;
  }finally{
    res?.close?.();
  }
}
async function runPlayerStickerPipeline(blob){
  const dec=await decodeImageBlob(blob);
  let workCanvas,rgbCanvas;
  try{
    const maxDim=Math.max(dec.w,dec.h);
    const scale=maxDim<256?(256/maxDim):maxDim>512?(512/maxDim):1;
    const W=Math.max(1,Math.round(dec.w*scale));
    const H=Math.max(1,Math.round(dec.h*scale));
    workCanvas=document.createElement('canvas');
    workCanvas.width=W;workCanvas.height=H;
    const wCtx=workCanvas.getContext('2d',{willReadFrequently:true});
    wCtx.drawImage(dec.src,0,0,W,H);
    const origData=wCtx.getImageData(0,0,W,H);

    // Canvas RGB com fundo neutro para segmentação e detecção de rosto consistentes
    rgbCanvas=document.createElement('canvas');
    rgbCanvas.width=W;rgbCanvas.height=H;
    const rCtx=rgbCanvas.getContext('2d');
    rCtx.fillStyle='#b4b4b4';
    rCtx.fillRect(0,0,W,H);
    rCtx.drawImage(workCanvas,0,0);

    const alreadyTransparent=hasTransparentBorderRGBA(origData.data,W,H);
    const vision=await getPlayerStickerVision();
    const cutData=new ImageData(new Uint8ClampedArray(origData.data),W,H);

    if(!alreadyTransparent){
      let segOk=false;
      if(vision?.segmenter){
        try{segOk=applyMediaPipePersonMask(cutData,W,H,vision.segmenter,rgbCanvas)}
        catch(err){console.warn('Falha na segmentação MediaPipe:',err)}
      }
      if(!segOk){
        cutData.data.set(origData.data);
        removeSolidBorderBgRGBA(cutData.data,W,H);
      }
    }

    // Limites do recorte (foreground)
    const d=cutData.data;
    let topFg=H,botFg=-1,leftFg=W,rightFg=-1,fgCount=0;
    for(let y=0;y<H;y++){
      for(let x=0;x<W;x++){
        if(d[(y*W+x)*4+3]>25){
          fgCount++;
          if(y<topFg)topFg=y;
          if(y>botFg)botFg=y;
          if(x<leftFg)leftFg=x;
          if(x>rightFg)rightFg=x;
        }
      }
    }
    if(!fgCount)return await imageBlobToWebp(blob);

    // Detecta o rosto principal para enquadrar no padrão figurinha (cabeça + pescoço/gola)
    let face=null;
    if(vision?.faceDetector){
      try{
        const dets=vision.faceDetector.detect(rgbCanvas)?.detections||[];
        let bestScore=-1;
        for(const det of dets){
          const b=det.boundingBox;
          if(!b||b.width<=0||b.height<=0)continue;
          const score=(b.width*b.height)*(1.2-0.4*(b.originY/Math.max(1,H)));
          if(score>bestScore){bestScore=score;face={fx:b.originX,fy:b.originY,fw:b.width,fh:b.height}}
        }
      }catch(err){console.warn('Falha na detecção facial MediaPipe:',err)}
    }

    const fgH=botFg-topFg+1,fgW=rightFg-leftFg+1;
    let cLeft=leftFg,cRight=rightFg+1,cTop=topFg,cBot=botFg+1;
    if(face){
      const {fx,fy,fw,fh}=face;
      const cx=fx+fw*0.5;
      const cropTop=Math.max(0,Math.min(topFg,Math.round(fy-fh*0.55)));
      const cropBottom=Math.min(H,Math.round(fy+fh*1.28));
      if(botFg>cropBottom+4){
        const taperStart=Math.max(0,Math.round(fy+fh*1.05));
        const taperSpan=Math.max(1,cropBottom-taperStart);
        const rx=Math.max(1,fw*0.92);
        for(let y=taperStart;y<Math.min(H,cropBottom);y++){
          const t=(y-taperStart)/taperSpan;
          const tPow=Math.pow(t,2.2);
          for(let x=0;x<W;x++){
            const dx=(x-cx)/rx;
            const curve=1-tPow-0.35*dx*dx*t;
            const mult=Math.max(0,Math.min(1,curve*3.5));
            const off=(y*W+x)*4+3;
            d[off]=Math.round(d[off]*mult);
          }
        }
        for(let y=cropBottom;y<H;y++){
          for(let x=0;x<W;x++)d[(y*W+x)*4+3]=0;
        }
      }
      let sL=W,sR=-1,sT=H,sB=-1;
      for(let y=cropTop;y<cropBottom;y++){
        for(let x=0;x<W;x++){
          if(d[(y*W+x)*4+3]>20){
            if(x<sL)sL=x;
            if(x>sR)sR=x;
            if(y<sT)sT=y;
            if(y>sB)sB=y;
          }
        }
      }
      if(sR>=sL&&sB>=sT){
        const maxHalfW=Math.round(fw*1.05);
        cLeft=Math.max(sL,Math.round(cx-maxHalfW));
        cRight=Math.min(sR+1,Math.round(cx+maxHalfW));
        cTop=sT;
        cBot=sB+1;
      }else{
        cLeft=leftFg;cRight=rightFg+1;cTop=topFg;cBot=Math.min(botFg+1,cropBottom);
      }
    }else if(fgH/Math.max(1,fgW)>1.35){
      cTop=topFg;
      cBot=Math.min(botFg+1,Math.round(topFg+fgW*1.15));
      let sL=W,sR=-1;
      for(let y=cTop;y<cBot;y++){
        for(let x=0;x<W;x++){
          if(d[(y*W+x)*4+3]>20){
            if(x<sL)sL=x;
            if(x>sR)sR=x;
          }
        }
      }
      if(sR>=sL){cLeft=sL;cRight=sR+1}
    }
    if(cRight<=cLeft||cBot<=cTop){cLeft=leftFg;cRight=rightFg+1;cTop=topFg;cBot=botFg+1}

    wCtx.putImageData(cutData,0,0);
    const targetSize=160;
    const pad=Math.round(targetSize*0.06);
    const inner=targetSize-pad*2;
    const cw=cRight-cLeft,ch=cBot-cTop;
    const ratio=Math.min(inner/Math.max(1,cw),inner/Math.max(1,ch));
    const nw=Math.max(1,Math.round(cw*ratio));
    const nh=Math.max(1,Math.round(ch*ratio));
    const out=document.createElement('canvas');
    out.width=targetSize;out.height=targetSize;
    const oCtx=out.getContext('2d');
    oCtx.imageSmoothingEnabled=true;
    oCtx.imageSmoothingQuality='high';
    oCtx.drawImage(workCanvas,cLeft,cTop,cw,ch,Math.round((targetSize-nw)/2),Math.round((targetSize-nh)/2),nw,nh);
    return out.toDataURL('image/webp',0.86);
  }finally{
    dec.close();
  }
}
function imageBlobToPlayerSticker(blob){
  const run=playerStickerQueue.then(()=>runPlayerStickerPipeline(blob)).catch(err=>{
    console.warn('Erro ao gerar figurinha do jogador; salvando imagem padrão.',err);
    return imageBlobToWebp(blob);
  });
  playerStickerQueue=run.then(()=>{},()=>{});
  return run;
}
function verifyImageUrlLoads(url){
  return new Promise(resolve=>{
    const im=new Image();
    im.referrerPolicy='no-referrer';
    const timer=setTimeout(()=>{im.onload=im.onerror=null;resolve(false)},15000);
    im.onload=()=>{clearTimeout(timer);resolve(im.naturalWidth>0)};
    im.onerror=()=>{clearTimeout(timer);resolve(false)};
    im.src=url;
  });
}
async function fetchPhotoAsImage(url,{asPlayerSticker=false,asLogoSticker=false}={}){
  const cleanUrl=String(url??'').trim();
  if(!cleanUrl||!/^https?:\/\/\S+$/i.test(cleanUrl))return null;
  const convert=blob=>asPlayerSticker?imageBlobToPlayerSticker(blob):imageBlobToWebp(blob,{trimTransparent:asLogoSticker});
  try{
    const res=await fetch(cleanUrl,{mode:'cors',referrerPolicy:'no-referrer'});
    if(res.ok){
      const blob=await res.blob();
      if(blob.type.startsWith('image/')||blob.size>0)return await convert(blob);
    }
  }catch{}
  if(location.protocol!=='file:'){
    try{
      const res=await fetch(`/api/image-proxy?url=${encodeURIComponent(cleanUrl)}`);
      const ctype=(res.headers.get('content-type')||'').toLowerCase();
      if(res.ok&&ctype.startsWith('image/')){
        const blob=await res.blob();
        return await convert(blob);
      }
    }catch{}
  }
  try{
    if(await verifyImageUrlLoads(cleanUrl))return cleanUrl;
  }catch{}
  return null;
}
function loadItemPhoto(item){
  if(!item?.photoUrl)return Promise.resolve(null);
  if(item.photoData!==undefined)return Promise.resolve(item.photoData);
  if(!item.photoPromise){
    item.photoPromise=fetchPhotoAsImage(item.photoUrl,{asPlayerSticker:true}).then(val=>{
      item.photoData=val;
      return val;
    }).catch(()=>{
      item.photoData=null;
      return null;
    });
  }
  return item.photoPromise;
}
function prefetchQueuePhotos(q,startIdx=0,limit=8){
  if(!q?.items?.length)return;
  const n=q.items.length;
  let started=0;
  for(let step=0;step<n&&started<limit;step++){
    const it=q.items[(startIdx+step)%n];
    if(it&&it.status!=='saved'&&it.photoUrl&&it.photoData===undefined){
      loadItemPhoto(it);
      started++;
    }
  }
}
function hasNonLatinScript(text){
  for(const ch of String(text??'')){
    if(/\p{L}/u.test(ch)&&!/\p{Script=Latin}|\p{Script=Common}|\p{Script=Inherited}/u.test(ch))return true;
  }
  return false;
}
function isEmptyPasteToken(v){
  const t=String(v??'').trim();
  return !t||/^[-—–]+$/.test(t)||/^(n\/a|null|sem valor|desconhecid[oa])$/i.test(t);
}
const PLAYER_POSITION_ALIASES=Object.freeze({
  'goleiro':'Goleiro','guarda redes':'Goleiro','goalkeeper':'Goleiro','gk':'Goleiro','gol':'Goleiro',
  'lateral direito':'Lateral-Direito','lateral dir':'Lateral-Direito','lat direito':'Lateral-Direito','lat dir':'Lateral-Direito','ala direito':'Lateral-Direito','ala dir':'Lateral-Direito','defesa direito':'Lateral-Direito','defensor direito':'Lateral-Direito','ld':'Lateral-Direito','rb':'Lateral-Direito','rwb':'Lateral-Direito',
  'lateral esquerdo':'Lateral-Esquerdo','lateral esq':'Lateral-Esquerdo','lat esquerdo':'Lateral-Esquerdo','lat esq':'Lateral-Esquerdo','ala esquerdo':'Lateral-Esquerdo','ala esq':'Lateral-Esquerdo','defesa esquerdo':'Lateral-Esquerdo','defensor esquerdo':'Lateral-Esquerdo','le':'Lateral-Esquerdo','lb':'Lateral-Esquerdo','lwb':'Lateral-Esquerdo',
  'zagueiro':'Zagueiro','zagueiro central':'Zagueiro','zagueiro direito':'Zagueiro','zagueiro esquerdo':'Zagueiro','defesa central':'Zagueiro','defensor central':'Zagueiro','central':'Zagueiro','beque':'Zagueiro','quarto zagueiro':'Zagueiro','libero':'Zagueiro','zag':'Zagueiro','cb':'Zagueiro',
  'volante':'Volante','primeiro volante':'Volante','segundo volante':'Volante','1o volante':'Volante','2o volante':'Volante','1 volante':'Volante','2 volante':'Volante','meia defensivo':'Volante','meio campista defensivo':'Volante','medio defensivo':'Volante','trinco':'Volante','vol':'Volante','cdm':'Volante','dm':'Volante',
  'meia':'Meia','meia central':'Meia','meia ofensivo':'Meia','meia atacante':'Meia','meia direita':'Meia','meia esquerda':'Meia','meia direito':'Meia','meia esquerdo':'Meia','meia armador':'Meia','meia ala':'Meia','meia interior':'Meia','armador':'Meia','meio campista':'Meia','meio campista central':'Meia','meio campista ofensivo':'Meia','meio campista direito':'Meia','meio campista esquerdo':'Meia','meio campo':'Meia','medio':'Meia','medio centro':'Meia','medio central':'Meia','medio ofensivo':'Meia','medio direito':'Meia','medio esquerdo':'Meia','medio ala':'Meia','interior':'Meia','interior direito':'Meia','interior esquerdo':'Meia','cm':'Meia','cam':'Meia','rm':'Meia','lm':'Meia','am':'Meia','mc':'Meia','mo':'Meia','me':'Meia','md':'Meia',
  'atacante':'Atacante','ponta':'Atacante','ponta direita':'Atacante','ponta esquerda':'Atacante','ponta direito':'Atacante','ponta esquerdo':'Atacante','extremo':'Atacante','extremo direito':'Atacante','extremo esquerdo':'Atacante','centroavante':'Atacante','centro avante':'Atacante','2o atacante':'Atacante','2 atacante':'Atacante','segundo atacante':'Atacante','avancado':'Atacante','ponta de lanca':'Atacante','falso 9':'Atacante','falso nove':'Atacante','atacante central':'Atacante','atacante direito':'Atacante','atacante esquerdo':'Atacante','st':'Atacante','cf':'Atacante','rw':'Atacante','lw':'Atacante','ss':'Atacante','fw':'Atacante','ca':'Atacante','pe':'Atacante','pd':'Atacante','sa':'Atacante',
  'tecnico':'Técnico','treinador':'Técnico','treinador principal':'Técnico','tecnico interino':'Técnico','comandante':'Técnico','coach':'Técnico','manager':'Técnico','head coach':'Técnico'
});
const PLAYER_PASTE_HEADER_TOKENS=new Set([
  '#','n','no','num','numero','ordem',
  'nome popular','nome','jogador','atleta',
  'nome completo',
  'posicao','pos',
  'data de nascimento','nascimento','data nascimento',
  'nacionalidade','pais',
  'valor de mercado','valor','mercado',
  'numero da camisa','camisa',
  'foto','imagem','url','link'
]);
function isPlayerPasteHeaderLine(raw){
  const line=String(raw??'').replace(/[\u200b-\u200d\ufeff]/g,'').trim();
  if(!line||extractPhotoUrl(line))return false;
  const rawParts=line.includes('\t')
    ? line.split('\t').map(s=>s.trim())
    : line.split(/\s{2,}/).map(s=>s.trim());
  if(rawParts.some(p=>Boolean(parsePasteDate(p))))return false;
  const tokens=rawParts
    .map(p=>normalizeText(p).replace(/[º°ª]/g,'o').replace(/[^a-z0-9#]+/g,' ').trim())
    .filter(Boolean);
  if(tokens.length<2)return false;
  const matched=tokens.filter(t=>PLAYER_PASTE_HEADER_TOKENS.has(t)).length;
  return matched>=3||(matched>=2&&(tokens[0]==='#'||tokens[0]==='nome popular'||tokens[0]==='nome'));
}
function matchPlayerPosition(raw){
  if(isEmptyPasteToken(raw))return '';
  const norm=normalizeText(raw).replace(/[º°ª]/g,'o').replace(/[^a-z0-9]+/g,' ').trim();
  if(!norm)return '';
  if(PLAYER_POSITION_ALIASES[norm])return PLAYER_POSITION_ALIASES[norm];
  return PLAYER_POSITIONS.find(p=>normalizeText(p).replace(/[^a-z0-9]+/g,' ').trim()===norm)||'';
}
function parsePasteDate(raw){
  if(isEmptyPasteToken(raw))return '';
  const s=String(raw).trim();
  let y,m,d;
  let match=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(match){d=Number(match[1]);m=Number(match[2]);y=Number(match[3])}
  else{
    match=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if(!match)return '';
    y=Number(match[1]);m=Number(match[2]);d=Number(match[3]);
  }
  if(y<1900||y>2100||m<1||m>12||d<1||d>31)return '';
  const dt=new Date(Date.UTC(y,m-1,d));
  if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)return '';
  return `${String(y).padStart(4,'0')}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
function parsePasteMarketValue(raw){
  if(isEmptyPasteToken(raw))return '';
  const cleaned=String(raw).trim().replace(/€|eur/gi,'').trim();
  if(!/^(?:\d{1,3}(?:\.\d{3})+|\d+)$/.test(cleaned))return '';
  const digits=cleaned.replace(/\./g,'');
  const n=Number(digits);
  if(!Number.isInteger(n)||n<0||n>999999999999)return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g,'.');
}
function parsePasteShirtNumber(raw){
  if(isEmptyPasteToken(raw))return '';
  const s=String(raw).trim().replace(/^#/,'');
  if(!/^\d{1,3}$/.test(s))return '';
  const n=Number(s);
  return Number.isInteger(n)&&n>=1&&n<=999?String(n):'';
}
function parsePlayerPaste(raw){
  const cleaned=String(raw??'').replace(/[\u200b-\u200d\ufeff]/g,'').replace(/^[\r\n]+|[\r\n]+$/g,'');
  let rawFields={nome_popular:'',nome_completo:'',posicao:'',data_nascimento:'',nacionalidade:'',valor_mercado:'',numero_camisa:''};
  let photoUrl='';
  if(cleaned.includes('\t')){
    const parts=cleaned.split('\t').map(s=>s.trim());
    const firstTok=parts[0]??'';
    const looksLikeIndex=/^#?\d{1,4}\.?$/.test(firstTok);
    const hasDateAt4=Boolean(parsePasteDate(parts[4]));
    const hasDateAt3=Boolean(parsePasteDate(parts[3]));
    const hasPosAt3=Boolean(matchPlayerPosition(parts[3]));
    const hasPosAt2=Boolean(matchPlayerPosition(parts[2]));
    const hasUrlAt8=Boolean(extractPhotoUrl(parts[8]));
    const hasUrlAt7=Boolean(extractPhotoUrl(parts[7]));
    const hasLeadingIndex=
      (looksLikeIndex&&(hasDateAt4||hasPosAt3||hasUrlAt8||(!hasDateAt3&&!hasPosAt2&&!hasUrlAt7&&parts.length>=8)))||
      (firstTok===''&&(hasDateAt4||hasUrlAt8));
    const cols=hasLeadingIndex?parts.slice(1):parts;
    photoUrl=cols.slice(7).map(extractPhotoUrl).find(Boolean)||'';
    let shirtRaw=cols[6]??'';
    if(!photoUrl){
      const urlInShirt=extractPhotoUrl(shirtRaw);
      if(urlInShirt){photoUrl=urlInShirt;shirtRaw=''}
    }
    rawFields={
      nome_popular:cols[0]??'',
      nome_completo:cols[1]??'',
      posicao:cols[2]??'',
      data_nascimento:cols[3]??'',
      nacionalidade:cols[4]??'',
      valor_mercado:cols[5]??'',
      numero_camisa:shirtRaw
    };
  }else{
    let parts=cleaned.trim()?cleaned.trim().split(/\s{2,}/).map(s=>s.trim()):[];
    const urlIdx=parts.findIndex(p=>Boolean(extractPhotoUrl(p)));
    if(urlIdx!==-1){
      photoUrl=extractPhotoUrl(parts[urlIdx]);
      const leftover=parts[urlIdx].replace(photoUrl,'').trim();
      parts=[...parts.slice(0,urlIdx),...(leftover?[leftover]:[]),...parts.slice(urlIdx+1)];
    }
    if(parts.length>=2&&/^#?\d{1,4}\.?$/.test(parts[0])&&!/^\d+$/.test(parts[1])){
      parts=parts.slice(1);
    }
    const dateIdx=parts.findIndex(p=>Boolean(parsePasteDate(p)));
    if(parts.length===7){
      rawFields={
        nome_popular:parts[0],
        nome_completo:parts[1],
        posicao:parts[2],
        data_nascimento:parts[3],
        nacionalidade:parts[4],
        valor_mercado:parts[5],
        numero_camisa:parts[6]
      };
    }else if(dateIdx>=1){
      rawFields.data_nascimento=parts[dateIdx];
      if(dateIdx>=3){
        rawFields.nome_popular=parts[0];
        rawFields.nome_completo=parts[1];
        rawFields.posicao=parts[2];
      }else if(dateIdx===2){
        rawFields.nome_popular=parts[0];
        if(matchPlayerPosition(parts[1]))rawFields.posicao=parts[1];
        else rawFields.nome_completo=parts[1];
      }else{
        rawFields.nome_popular=parts[0];
      }
      const after=parts.slice(dateIdx+1);
      if(after.length){
        let rest=after;
        if(!parsePasteMarketValue(after[0])&&!parsePasteShirtNumber(after[0])){
          rawFields.nacionalidade=after[0];
          rest=after.slice(1);
        }
        if(rest.length>=2){
          rawFields.valor_mercado=rest[0];
          rawFields.numero_camisa=rest[1];
        }else if(rest.length===1){
          const tok=rest[0];
          const looksMoney=/\.|€|eur/i.test(tok)||( /^\d+$/.test(tok)&&Number(tok)>=1000 );
          if(looksMoney)rawFields.valor_mercado=tok;
          else rawFields.numero_camisa=tok;
        }
      }
    }else{
      rawFields={
        nome_popular:parts[0]??'',
        nome_completo:parts[1]??'',
        posicao:parts[2]??'',
        data_nascimento:parts[3]??'',
        nacionalidade:parts[4]??'',
        valor_mercado:parts[5]??'',
        numero_camisa:parts[6]??''
      };
    }
  }
  const values={
    nome_popular:isEmptyPasteToken(rawFields.nome_popular)?'':rawFields.nome_popular.trim(),
    nome_completo:isEmptyPasteToken(rawFields.nome_completo)?'':rawFields.nome_completo.trim(),
    posicao:matchPlayerPosition(rawFields.posicao),
    data_nascimento:parsePasteDate(rawFields.data_nascimento),
    nacionalidade:isEmptyPasteToken(rawFields.nacionalidade)||/^\d[\d.]*$/.test(rawFields.nacionalidade.trim())?'':rawFields.nacionalidade.trim(),
    valor_mercado:parsePasteMarketValue(rawFields.valor_mercado),
    numero_camisa:parsePasteShirtNumber(rawFields.numero_camisa)
  };
  const missing=Object.entries(values).filter(([,v])=>!v).map(([k])=>k);
  const rawPosicao=isEmptyPasteToken(rawFields.posicao)?'':rawFields.posicao.trim();
  return {values,missing,rawPosicao,photoUrl};
}
const PLAYER_PASTE_FIELDS=['nome_popular','nome_completo','posicao','data_nascimento','nacionalidade','valor_mercado','numero_camisa'];
let playerQueue=null;
let playerQueueSavedPrefix='';
let lastBulkPlayerPaste=null;
function bulkPasteStorageKey(){return 'pd-last-bulk-player-paste:'+(user?.id||'anon')}
function readLastBulkPlayerPaste(){
  if(lastBulkPlayerPaste)return lastBulkPlayerPaste;
  try{
    const raw=JSON.parse(sessionStorage.getItem(bulkPasteStorageKey())||'null');
    if(raw&&typeof raw.clubId==='string'&&typeof raw.signature==='string'){
      lastBulkPlayerPaste=raw;
      return raw;
    }
  }catch{}
  return null;
}
function storeLastBulkPlayerPaste(val){
  lastBulkPlayerPaste=val||null;
  try{
    if(val)sessionStorage.setItem(bulkPasteStorageKey(),JSON.stringify(val));
    else sessionStorage.removeItem(bulkPasteStorageKey());
  }catch{}
}
function findDuplicatePlayerInClub({nome_completo,data_nascimento,clube_id},excludeId=null){
  const fullName=normalizeText(nome_completo).replace(/\s+/g,' ');
  const dob=String(data_nascimento??'').trim();
  if(!clube_id||!fullName||!dob)return null;
  return data.jogadores.find(p=>
    p.id!==excludeId&&
    p.clube_id===clube_id&&
    normalizeText(p.nome_completo).replace(/\s+/g,' ')===fullName&&
    String(p.data_nascimento??'').trim()===dob
  )||null;
}
function findDuplicateLineupKeyInClub({nome_popular,numero_camisa,posicao,clube_id},excludeId=null){
  const nameKey=normalizeExactPopularName(nome_popular);
  if(!clube_id||!nameKey)return null;
  const isCoach=posicao==='Técnico';
  if(isCoach){
    return data.jogadores.find(p=>
      p.id!==excludeId&&
      p.clube_id===clube_id&&
      p.posicao==='Técnico'&&
      normalizeExactPopularName(p.nome_popular)===nameKey
    )||null;
  }
  const shirt=normalizeShirtVal(numero_camisa);
  if(!shirt)return null;
  return data.jogadores.find(p=>
    p.id!==excludeId&&
    p.clube_id===clube_id&&
    p.posicao!=='Técnico'&&
    normalizeShirtVal(p.numero_camisa)===shirt&&
    normalizeExactPopularName(p.nome_popular)===nameKey
  )||null;
}
function findSameShirtPlayersInClub(clubeId,numeroCamisa,excludeId=null){
  const shirt=normalizeShirtVal(numeroCamisa);
  if(!clubeId||!shirt)return [];
  return data.jogadores.filter(p=>
    p.id!==excludeId&&
    p.clube_id===clubeId&&
    p.posicao!=='Técnico'&&
    normalizeShirtVal(p.numero_camisa)===shirt
  );
}
function findNextUnsavedIndex(q,fromIndex){
  if(!q?.items?.length)return -1;
  const n=q.items.length;
  for(const wanted of ['pending','error','skipped']){
    for(let step=1;step<=n;step++){
      const i=(fromIndex+step)%n;
      if(q.items[i].status===wanted)return i;
    }
  }
  return -1;
}
function findPrevUnsavedIndex(q,fromIndex){
  if(!q?.items?.length)return -1;
  const n=q.items.length;
  for(let step=1;step<n;step++){
    const i=(fromIndex-step+n)%n;
    if(q.items[i].status!=='saved')return i;
  }
  return -1;
}
function renderBatchProgress(container,q,{onJump,onPrev,onSkip,onClear}){
  if(!container)return;
  if(!q?.items?.length){container.hidden=true;container.innerHTML='';return}
  container.hidden=false;
  const total=q.items.length;
  const current=q.index+1;
  const saved=q.items.filter(it=>it.status==='saved').length;
  const errored=q.items.filter(it=>it.status==='error').length;
  const skipped=q.items.filter(it=>it.status==='skipped').length;
  const unsaved=total-saved;
  const percent=Math.round((saved/total)*100);
  const currentItem=q.items[q.index];
  const currentName=currentItem?.parsed?.values?.nome_popular||currentItem?.parsed?.values?.nome_completo||`Linha ${current}`;
  const statusLabels={saved:'salvo',skipped:'pulado',pending:'pendente',error:'erro ao salvar'};
  let barHtml='';
  if(total<=60){
    barHtml=`<div class="batch-bar batch-bar-segmented" role="progressbar" aria-label="Progresso de preenchimento dos jogadores" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${current}" aria-valuetext="Jogador ${current} de ${total} — ${esc(currentName)}">${q.items.map((it,i)=>{
      const isCurrent=i===q.index;
      const cls=isCurrent?'is-current':it.status==='saved'?'is-saved':it.status==='error'?'is-error':it.status==='skipped'?'is-skipped':'is-pending';
      const label=it.parsed.values.nome_popular||it.parsed.values.nome_completo||`Linha ${i+1}`;
      const stateText=isCurrent?'atual':statusLabels[it.status];
      return `<button type="button" class="batch-seg ${cls}" data-batch-jump="${i}" title="${i+1} de ${total} · ${esc(label)} (${stateText})" aria-label="Jogador ${i+1} de ${total}: ${esc(label)} (${stateText})" ${it.status==='saved'?'disabled':''}></button>`;
    }).join('')}</div>`;
  }else{
    const savedPct=(saved/total)*100;
    const posPct=((current)/total)*100;
    barHtml=`<div class="batch-bar batch-bar-continuous" role="progressbar" aria-label="Progresso de preenchimento dos jogadores" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${current}" aria-valuetext="Jogador ${current} de ${total} — ${esc(currentName)}"><div class="batch-fill-current" style="width:${posPct.toFixed(2)}%"></div><div class="batch-fill-saved" style="width:${savedPct.toFixed(2)}%"></div></div>`;
  }
  const summaryParts=[`${saved} ${saved===1?'salvo':'salvos'}`];
  if(errored)summaryParts.push(`${errored} com erro`);
  if(skipped)summaryParts.push(`${skipped} ${skipped===1?'pulado':'pulados'}`);
  summaryParts.push(`${percent}%`);
  container.innerHTML=`<div class="batch-head"><div class="batch-title"><span class="batch-counter">${current} de ${total}</span><span class="batch-player">${esc(currentName)}</span></div><div class="batch-summary">${summaryParts.join(' · ')}</div></div>${barHtml}<div class="batch-actions"><span class="batch-hint">${total<=60?'Verde: salvo · destaque: atual · clique em uma barra para ir ao jogador':'Avança automaticamente ao salvar cada jogador'}</span><div class="batch-btns">${unsaved>1?'<button type="button" class="secondary" data-batch-prev>Anterior</button><button type="button" class="secondary" data-batch-skip>Pular</button>':''}<button type="button" class="secondary" data-batch-clear>Encerrar fila</button></div></div>`;
  container.querySelectorAll('[data-batch-jump]').forEach(b=>b.onclick=()=>{
    const idx=Number(b.dataset.batchJump);
    if(Number.isInteger(idx)&&idx>=0&&idx<total&&q.items[idx].status!=='saved'&&idx!==q.index)onJump(idx);
  });
  container.querySelector('[data-batch-prev]')?.addEventListener('click',onPrev);
  container.querySelector('[data-batch-skip]')?.addEventListener('click',onSkip);
  container.querySelector('[data-batch-clear]')?.addEventListener('click',onClear);
}
async function copyText(text){
  if(!text)return false;
  try{
    if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return true}
  }catch{}
  try{
    const ta=document.createElement('textarea');
    ta.value=text;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';
    document.body.append(ta);ta.select();
    const ok=document.execCommand('copy');
    ta.remove();
    return ok;
  }catch{return false}
}
function bindQuickPlayerPaste(form,{multi=false,isPosPinned=()=>false,getPinnedPos=()=>'',message=notify,onClearImage=()=>{},onSetImage=()=>{},onLoadingImage=()=>{},onFailedPhoto=()=>{},hasImage=()=>false,onAutoSave=null}={}){
  const pasteInput=form.querySelector('[data-quick-paste]');
  const btn=form.querySelector('[data-process-paste]');
  const progressEl=form.querySelector('[data-batch-progress]');
  if(!pasteInput||!btn)return null;
  let applyGen=0, photoGen=0;
  const cancelAutoPhoto=()=>{photoGen++};
  for(const key of PLAYER_PASTE_FIELDS){
    const el=form.elements.namedItem(key);
    if(!el)continue;
    const clearErr=()=>el.classList.remove('field-missing');
    el.addEventListener('input',clearErr);
    el.addEventListener('change',clearErr);
  }
  const posEl=form.elements.namedItem('posicao');
  if(posEl){
    posEl.addEventListener('change',()=>{
      if(form._waitPosToPhoto&&posEl.value){
        form._waitPosToPhoto=false;
        posEl.classList.remove('field-missing');
        const fullNameEl=form.elements.namedItem('nome_completo');
        const nextEl=hasNonLatinScript(fullNameEl?.value)
          ? fullNameEl
          : (hasImage()?form.querySelector('button[type="submit"]'):form.querySelector('.paste'));
        nextEl?.focus();
        setTimeout(()=>{if(document.activeElement===posEl)nextEl?.focus()},0);
      }
    });
  }
  const applyParsed=async(parsed,{prefix='',queueInfo=null,item=null,photoSummary='',autoSave=false}={})=>{
    const gen=++applyGen;
    const curPhotoGen=++photoGen;
    const queueRef=multi?playerQueue:null;
    const {values,missing,rawPosicao}=parsed;
    const missingSet=new Set(missing);
    let hasMissing=false;
    for(const key of PLAYER_PASTE_FIELDS){
      const el=form.elements.namedItem(key);
      if(!el)continue;
      if(key==='posicao'&&isPosPinned()){el.classList.remove('field-missing');continue}
      el.value=values[key];
      if(key==='valor_mercado')el.setCustomValidity('');
      const isMissing=missingSet.has(key);
      el.classList.toggle('field-missing',isMissing);
      if(isMissing)hasMissing=true;
    }
    const foreignFullName=hasNonLatinScript(values.nome_completo);
    const foreignPopularName=hasNonLatinScript(values.nome_popular);
    if(foreignFullName)form.elements.namedItem('nome_completo')?.classList.add('field-missing');
    if(foreignPopularName)form.elements.namedItem('nome_popular')?.classList.add('field-missing');

    const evaluateItem=({hasPhoto,photoFailed=false,photoLoading=false})=>{
      const currentClubId=form.elements.namedItem('clube_id')?.value||'';
      const hasClub=Boolean(currentClubId&&get('clubes',currentClubId));
      const currentPos=isPosPinned()?(getPinnedPos()||posEl?.value||''):(posEl?.value||'');
      const dup=hasClub?findDuplicatePlayerInClub({nome_completo:values.nome_completo,data_nascimento:values.data_nascimento,clube_id:currentClubId}):null;
      const dupLineupKey=hasClub?findDuplicateLineupKeyInClub({nome_popular:values.nome_popular,numero_camisa:values.numero_camisa,posicao:currentPos,clube_id:currentClubId}):null;
      const missingName=!values.nome_popular;
      const needsPosition=!currentPos||!PLAYER_POSITIONS.includes(currentPos);
      const valorDigits=String(values.valor_mercado??'').replace(/\./g,'');
      const valorNum=valorDigits===''?null:Number(valorDigits);
      const invalidValor=valorNum!==null&&(!Number.isInteger(valorNum)||valorNum<0);
      const shirtRaw=String(values.numero_camisa??'').trim();
      const shirtNum=shirtRaw===''?null:Number(shirtRaw);
      const invalidShirt=shirtNum!==null&&(!Number.isInteger(shirtNum)||shirtNum<1||shirtNum>999);
      const reasons=[];
      if(dup)reasons.push('dup');
      if(dupLineupKey)reasons.push('dup_lineup_key');
      if(!hasClub)reasons.push('no_club');
      if(missingName)reasons.push('no_name');
      if(needsPosition)reasons.push('no_position');
      if(foreignFullName||foreignPopularName)reasons.push('foreign_name');
      if(!hasPhoto&&!photoLoading)reasons.push(photoFailed?'photo_failed':'no_photo');
      if(invalidValor)reasons.push('invalid_value');
      if(invalidShirt)reasons.push('invalid_shirt');
      return {reasons,dup,dupLineupKey,hasClub,currentClubId,currentPos,needsPosition,foreignFullName,foreignPopularName,valorNum,shirtNum};
    };

    const canAutoSaveItem=Boolean(autoSave&&multi&&typeof onAutoSave==='function'&&(!item||item.status==='pending'));
    const tryAutoSave=photoValue=>{
      if(!canAutoSaveItem)return false;
      if(queueRef&&(playerQueue!==queueRef||playerQueue.items[playerQueue.index]!==item))return false;
      const ev=evaluateItem({hasPhoto:Boolean(photoValue),photoFailed:false});
      if(ev.reasons.length>0)return false;
      const payload={
        nome_popular:values.nome_popular.trim(),
        nome_completo:values.nome_completo.trim()||null,
        posicao:ev.currentPos,
        data_nascimento:values.data_nascimento||null,
        nacionalidade:values.nacionalidade.trim()||null,
        valor_mercado:ev.valorNum,
        clube_id:ev.currentClubId,
        numero_camisa:ev.shirtNum,
        imagem:photoValue
      };
      if(playerQueue){
        playerQueue.autoSavedTotal=(playerQueue.autoSavedTotal||0)+1;
        playerQueue.autoSavedRun=(playerQueue.autoSavedRun||0)+1;
      }
      onAutoSave(payload);
      return true;
    };

    const pasteEl=form.querySelector('.paste');
    const submitBtn=form.querySelector('button[type="submit"]');
    const photoNote=photoSummary?` (${photoSummary})`:'';
    const queueLabel=queueInfo?`Jogador ${queueInfo.current} de ${queueInfo.total}`:'';
    const reasonText=code=>{
      if(code==='no_club')return 'selecione (ou fixe) o clube';
      if(code==='no_name')return 'preencha o nome popular';
      if(code==='no_position')return rawPosicao?`posição "${rawPosicao}" não reconhecida`:'sem posição';
      if(code==='foreign_name')return foreignFullName?'nome completo em outro idioma/alfabeto':'nome popular em outro idioma/alfabeto';
      if(code==='photo_failed')return 'não foi possível baixar a foto automaticamente (o site pode estar bloqueando/protegido por Cloudflare) — abra o link ou cole com Ctrl+V';
      if(code==='no_photo')return 'sem foto — cole com Ctrl+V';
      if(code==='invalid_value')return 'valor de mercado inválido';
      if(code==='invalid_shirt')return 'número da camisa inválido';
      return '';
    };

    let reviewAutoRun=0;
    let reviewCopyNote='';
    const renderReviewStatus=({hasPhoto,photoFailed=false,photoLoading=false,extraNote=''})=>{
      const ev=evaluateItem({hasPhoto,photoFailed,photoLoading});
      const autoPrefix=reviewAutoRun?`${reviewAutoRun} ${reviewAutoRun===1?'jogador salvo':'jogadores salvos'} automaticamente. `:'';
      const leadPrefix=autoPrefix||prefix;
      const head=leadPrefix&&queueLabel?`${leadPrefix}${queueLabel}`:queueLabel||leadPrefix.trim();
      if(ev.dup){
        message(`${head?head+': ':''}"${ev.dup.nome_completo}" (${date(ev.dup.data_nascimento)}) já está cadastrado no clube ${name('clubes',ev.currentClubId)}.${queueInfo?' Clique em "Pular" para avançar.':''}`,true);
        return ev;
      }
      if(ev.dupLineupKey){
        const k=ev.dupLineupKey;
        message(`${head?head+': ':''}já existe "${k.nome_popular}"${k.numero_camisa!=null?` (#${k.numero_camisa})`:''} cadastrado no clube ${name('clubes',ev.currentClubId)}.${queueInfo?' Clique em "Pular" para avançar.':''}`,true);
        return ev;
      }
      if(multi&&queueInfo&&ev.reasons.length){
        const list=ev.reasons.map(reasonText).filter(Boolean).join('; ');
        const playerLabel=values.nome_popular?` (${values.nome_popular})`:'';
        message(`${autoPrefix||prefix}Revisão necessária — ${queueLabel}${playerLabel}: ${list}.${photoNote}${reviewCopyNote}${extraNote}`,true);
        return ev;
      }
      if(ev.needsPosition){
        const posReason=rawPosicao?`posição "${rawPosicao}" não reconhecida — selecione para continuar.`:'selecione a posição para continuar.';
        message(`${head?head+': ':''}${posReason}${photoNote}${reviewCopyNote}${extraNote}`,true);
      }else if(ev.foreignFullName||ev.foreignPopularName){
        message(`${head?head+': ':''}nome em outro idioma/alfabeto — revise antes de salvar.${photoNote}${reviewCopyNote}${extraNote}`,true);
      }else if(hasMissing){
        message(`${head?head+': ':''}algumas informações não foram identificadas (destacadas em vermelho).${photoNote}${reviewCopyNote}${extraNote}`,true);
      }else{
        message(`${head?`${head} carregado`:'Dados processados com sucesso'}${photoNote}.${reviewCopyNote}${extraNote}`,false);
      }
      return ev;
    };

    const focusForReview=(ev,hasPhoto)=>{
      let targetFocus=submitBtn;
      let selectText=false;
      if(ev.dup&&queueInfo){targetFocus=form.querySelector('[data-batch-skip]')||submitBtn}
      else if(!ev.hasClub){targetFocus=form.querySelector('[data-key="clube_id"] input[type="text"]')||submitBtn}
      else if(!values.nome_popular){targetFocus=form.elements.namedItem('nome_popular')||submitBtn}
      else if(ev.needsPosition){targetFocus=posEl||submitBtn}
      else if(ev.foreignFullName){targetFocus=form.elements.namedItem('nome_completo')||submitBtn;selectText=true}
      else if(ev.foreignPopularName){targetFocus=form.elements.namedItem('nome_popular')||submitBtn;selectText=true}
      else if(!hasPhoto){targetFocus=pasteEl||submitBtn}
      targetFocus?.focus();
      if(selectText)targetFocus?.select?.();
      return {targetFocus,selectText};
    };

    const stopForReview=async({hasPhoto,photoFailed=false,photoLoading=false,extraNote=''})=>{
      reviewAutoRun=playerQueue?.autoSavedRun||0;
      if(playerQueue)playerQueue.autoSavedRun=0;
      const ev=renderReviewStatus({hasPhoto,photoFailed,photoLoading,extraNote});
      form._waitPosToPhoto=ev.needsPosition&&!ev.dup;
      const {targetFocus,selectText}=focusForReview(ev,hasPhoto);
      const copied=!ev.dup&&values.nome_popular?await copyText(values.nome_popular):false;
      if(gen!==applyGen||!form.isConnected)return;
      reviewCopyNote=copied?` Nome popular "${values.nome_popular}" copiado.`:'';
      if(copied)renderReviewStatus({hasPhoto,photoFailed,photoLoading,extraNote});
      targetFocus?.focus();
      if(selectText)targetFocus?.select?.();
    };

    const hasLinkedPhoto=Boolean(item?.photoUrl);
    const readyPhoto=item?.photoData||null;
    if(readyPhoto){
      onSetImage(readyPhoto);
      if(tryAutoSave(readyPhoto))return;
      await stopForReview({hasPhoto:true,photoFailed:false,extraNote:' Foto vinculada carregada.'});
      return;
    }

    const retryPhoto=()=>{
      if(!item)return;
      item.photoData=undefined;
      item.photoPromise=null;
      if(multi&&playerQueue)loadCurrentQueueItem({autoSave:true});
      else applyParsed(parsed,{item});
    };
    if(hasLinkedPhoto&&item.photoData===undefined){
      onClearImage();
      onLoadingImage(true);
      const preCheck=evaluateItem({hasPhoto:true,photoFailed:false});
      const autoCandidate=Boolean(canAutoSaveItem&&preCheck.reasons.length===0);
      if(autoCandidate){
        const runNote=playerQueue?.autoSavedRun?`${playerQueue.autoSavedRun} ${playerQueue.autoSavedRun===1?'salvo':'salvos'} automaticamente · `:'';
        message(`${runNote}Processando ${queueLabel} (${values.nome_popular}) — carregando foto…`);
        const loaded=await loadItemPhoto(item);
        if(curPhotoGen!==photoGen||gen!==applyGen||!form.isConnected||(queueRef&&playerQueue!==queueRef))return;
        onLoadingImage(false);
        if(loaded){
          onSetImage(loaded);
          if(tryAutoSave(loaded))return;
          await stopForReview({hasPhoto:true,photoFailed:false,extraNote:' Foto vinculada carregada.'});
        }else{
          onFailedPhoto(item.photoUrl,retryPhoto);
          await stopForReview({hasPhoto:false,photoFailed:true});
        }
        return;
      }
      await stopForReview({hasPhoto:false,photoFailed:false,photoLoading:true,extraNote:' Carregando foto vinculada…'});
      if(curPhotoGen!==photoGen||gen!==applyGen||!form.isConnected)return;
      const loaded=await loadItemPhoto(item);
      if(curPhotoGen!==photoGen||gen!==applyGen||!form.isConnected)return;
      onLoadingImage(false);
      if(loaded){
        onSetImage(loaded);
        const ev=renderReviewStatus({hasPhoto:true,photoFailed:false,extraNote:' Foto vinculada carregada.'});
        if(!ev.dup&&!ev.needsPosition&&!ev.foreignFullName&&!ev.foreignPopularName&&ev.hasClub&&!form.querySelector('input:focus, select:focus')){
          submitBtn?.focus();
        }
      }else{
        onFailedPhoto(item.photoUrl,retryPhoto);
        renderReviewStatus({hasPhoto:false,photoFailed:true});
      }
      return;
    }

    onClearImage();
    const photoFailed=Boolean(hasLinkedPhoto&&item.photoData===null);
    if(photoFailed){
      onFailedPhoto(item.photoUrl,retryPhoto);
    }
    await stopForReview({hasPhoto:false,photoFailed});
  };
  const syncProgress=()=>{
    if(!multi||!progressEl)return;
    renderBatchProgress(progressEl,playerQueue,{
      onJump:idx=>{
        if(!playerQueue)return;
        playerQueue.autoSavedRun=0;
        playerQueue.index=idx;
        onClearImage();
        loadCurrentQueueItem({autoSave:false});
      },
      onPrev:()=>{
        if(!playerQueue)return;
        const prevIdx=findPrevUnsavedIndex(playerQueue,playerQueue.index);
        if(prevIdx===-1||prevIdx===playerQueue.index){message('Não há outro jogador pendente anterior.',true);return}
        playerQueue.autoSavedRun=0;
        playerQueue.index=prevIdx;
        onClearImage();
        loadCurrentQueueItem({autoSave:false});
      },
      onSkip:()=>{
        if(!playerQueue)return;
        playerQueue.autoSavedRun=0;
        playerQueue.items[playerQueue.index].status='skipped';
        const nextIdx=findNextUnsavedIndex(playerQueue,playerQueue.index);
        if(nextIdx===-1||nextIdx===playerQueue.index){
          syncProgress();
          message('Este é o último jogador pendente da fila. Salve ou clique em "Encerrar fila".',true);
          return;
        }
        playerQueue.index=nextIdx;
        onClearImage();
        loadCurrentQueueItem({prefix:'Jogador pulado. ',autoSave:true});
      },
      onClear:()=>{
        if(playerQueue?.isBulk&&!playerQueue.items.some(it=>it.status==='saved')){
          const cur=readLastBulkPlayerPaste();
          if(cur&&cur.signature===playerQueue.signature){
            storeLastBulkPlayerPaste(playerQueue.prevBulkPaste||null);
          }
        }
        playerQueue=null;
        cancelAutoPhoto();
        form._waitPosToPhoto=false;
        onClearImage();
        for(const key of PLAYER_PASTE_FIELDS){
          const el=form.elements.namedItem(key);
          if(!el)continue;
          el.classList.remove('field-missing');
          if(key==='posicao'&&isPosPinned())continue;
          el.value='';
        }
        syncProgress();
        message('Fila de jogadores encerrada.');
        pasteInput.focus();
      }
    });
  };
  const loadCurrentQueueItem=({prefix='',photoSummary='',autoSave=true}={})=>{
    if(!multi||!playerQueue?.items?.length){syncProgress();return}
    const item=playerQueue.items[playerQueue.index];
    if(!item){playerQueue=null;syncProgress();return}
    syncProgress();
    prefetchQueuePhotos(playerQueue,playerQueue.index);
    applyParsed(item.parsed,{prefix,queueInfo:{current:playerQueue.index+1,total:playerQueue.items.length},item,photoSummary,autoSave});
  };
  const run=async()=>{
    const text=pasteInput.value;
    if(!text.trim()){message('Cole os dados do jogador antes de processar.',true);pasteInput.focus();return}
    if(multi){
      const lines=splitPlayerPasteLines(text).filter(l=>!isPlayerPasteHeaderLine(l));
      if(!lines.length){message('Cole os dados do jogador antes de processar.',true);pasteInput.focus();return}
      const isBulk=lines.length>1;
      const currentClubId=form.elements.namedItem('clube_id')?.value||'';
      const signature=lines.map(l=>l.trim()).join('\n');
      const prevBulk=readLastBulkPlayerPaste();
      if(isBulk&&currentClubId&&prevBulk&&prevBulk.clubId===currentClubId&&prevBulk.signature!==signature){
        const clubLabel=name('clubes',currentClubId);
        message(`Não é permitido processar dois elencos diferentes seguidos para o mesmo clube (${clubLabel}). Altere o clube antes de continuar.`,true);
        const clubInput=form.querySelector('[data-key="clube_id"] input[type="text"]');
        if(clubInput&&!clubInput.readOnly)clubInput.focus();
        else form.querySelector('[data-pin="clube_id"]')?.focus();
        return;
      }
      const items=lines.map(raw=>{
        const parsed=parsePlayerPaste(raw);
        return {raw,parsed,status:'pending',photoUrl:parsed.photoUrl||null,photoData:undefined,photoPromise:null};
      });
      const withPhotos=items.filter(it=>Boolean(it.photoUrl)).length;
      const photoSummary=withPhotos?`${withPhotos} de ${items.length} ${withPhotos===1?'foto identificada':'fotos identificadas'}`:'';
      playerQueue={items,index:0,autoSavedTotal:0,autoSavedRun:0,isBulk,signature,prevBulkPaste:prevBulk};
      if(isBulk&&currentClubId)storeLastBulkPlayerPaste({clubId:currentClubId,signature});
      pasteInput.value='';
      onClearImage();
      loadCurrentQueueItem({photoSummary,autoSave:true});
      return;
    }
    const lines=splitPlayerPasteLines(text).filter(l=>!isPlayerPasteHeaderLine(l));
    if(!lines.length){message('Cole os dados do jogador antes de processar.',true);pasteInput.focus();return}
    const firstLine=lines[0];
    const parsed=parsePlayerPaste(firstLine);
    const singleItem=parsed.photoUrl?{raw:firstLine,parsed,status:'pending',photoUrl:parsed.photoUrl,photoData:undefined,photoPromise:null}:null;
    await applyParsed(parsed,{item:singleItem});
  };
  btn.onclick=run;
  pasteInput.addEventListener('paste',()=>{setTimeout(()=>{if(pasteInput.value.trim())btn.focus()},0)});
  const onKey=e=>{
    if(multi){
      if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run()}
    }else if(e.key==='Enter'){
      e.preventDefault();run();
    }
  };
  pasteInput.addEventListener('keydown',onKey);
  return {loadCurrentQueueItem,syncProgress,cancelAutoPhoto};
}
let data=Object.fromEntries(tables.map(t=>[t,[]])), page='home', reg='campeonatos', audience='clubes', perf='geral', jogosTab='realizados', jogosAutoRound=true, edit=null, image=null, user=null, dangerFilter={camp:'',season:''}, filter={camp:'',year:'',club:'',round:'',metric:'media',lineup:'with',attendance:'all'}, futureFilter={camp:'',season:'',round:'',club:''}, postponedFilter={camp:'',season:'',club:''}, futurePage=1, postponedPage=1, futureStaging=null, pendingFuturePrefill=null, lineupBatchQueue=null, lineupBatchSeq=0, initialLineupPasteMode='single', busy=false, schemaPending=false, futureSchemaPending=false, assistSchemaPending=false, jogosView='list';
let pendingBgSaves=0, optimisticSeq=0, bgSaveErrors=[], activePlayersView=null, pendingFormRestore=null, pendingGameRestore=null;
let lastInsertedGame=null, returnToGameFormAfterEdit=false, editingBatchItemIndex=null;
const inFlightGameSaves=new Map(), resolvedGameIds=new Map(), failedGameSaveErrIds=new Map();
const BG_SAVE_CONCURRENCY=4;
let activeBgSaves=0, bgSaveQueue=[];
function drainBgSaveQueue(){
  while(activeBgSaves<BG_SAVE_CONCURRENCY&&bgSaveQueue.length){
    const task=bgSaveQueue.shift();
    activeBgSaves++;
    task().finally(()=>{
      activeBgSaves--;
      drainBgSaveQueue();
    });
  }
}
let syncingInBackground=false;
function updateConnectionStatus(){
  const el=$('#status');
  if(!el)return;
  if(pendingBgSaves>0){
    el.textContent=`Supabase · salvando (${pendingBgSaves})…`;
  }else if(syncingInBackground){
    el.textContent='Supabase · sincronizando…';
  }else{
    el.textContent=(schemaPending||futureSchemaPending)?'Supabase · migração pendente':'Supabase · conectado';
  }
}
window.addEventListener('beforeunload',e=>{
  if(pendingBgSaves>0){e.preventDefault();e.returnValue=''}
});
function renderBgErrors(){
  const el=$('#bg-errors');
  if(!el)return;
  if(!bgSaveErrors.length){el.hidden=true;el.innerHTML='';return}
  el.hidden=false;
  el.innerHTML=bgSaveErrors.map(err=>`<div class="bg-error-item"><div class="bg-error-text"><strong>Erro ao salvar "${esc(err.label)}"</strong><span>${esc(err.message)}</span></div><div class="bg-error-actions"><button type="button" class="secondary" data-bg-retry="${esc(err.id)}">Tentar novamente</button><button type="button" class="secondary" data-bg-load="${esc(err.id)}">Abrir no formulário</button><button type="button" class="secondary bg-error-close" data-bg-dismiss="${esc(err.id)}" aria-label="Fechar">×</button></div></div>`).join('');
  el.querySelectorAll('[data-bg-retry]').forEach(b=>b.onclick=()=>{
    const err=bgSaveErrors.find(e=>e.id===b.dataset.bgRetry);
    if(!err)return;
    if(err.type==='game')retryBgGameSave(err.id);
    else retryBgPlayerSave(err.id);
  });
  el.querySelectorAll('[data-bg-load]').forEach(b=>b.onclick=()=>{
    const err=bgSaveErrors.find(e=>e.id===b.dataset.bgLoad);
    if(!err)return;
    if(err.type==='game')loadBgFailedGame(err.id);
    else loadBgFailedPlayer(err.id);
  });
  el.querySelectorAll('[data-bg-dismiss]').forEach(b=>b.onclick=()=>{
    bgSaveErrors=bgSaveErrors.filter(e=>e.id!==b.dataset.bgDismiss);
    renderBgErrors();
  });
}
function enqueueBackgroundPlayerSave(payload,{queueRef=null,queueIdx=null}={}){
  const tempId=`temp-${++optimisticSeq}-${Date.now()}`;
  const optimisticRow={...payload,id:tempId,created_at:new Date().toISOString(),_pending:true};
  data.jogadores=[...data.jogadores,optimisticRow];
  if(queueRef&&queueRef===playerQueue&&queueIdx!=null&&queueRef.items[queueIdx]){
    queueRef.items[queueIdx].status='saved';
  }
  pendingBgSaves++;
  updateConnectionStatus();
  activePlayersView?.refreshTable?.();
  activePlayersView?.syncProgress?.();
  bgSaveQueue.push(()=>db.from('jogadores').insert(payload).select('*').single().then(({data:row,error})=>{
    if(error)throw error;
    if(!row?.id)throw new Error('O banco não retornou o jogador cadastrado.');
    let replaced=false;
    if(row.imagem!==undefined)cacheImageLocally('jogadores',row.id,row.imagem);
    data.jogadores=data.jogadores.map(p=>{if(p.id===tempId){replaced=true;return row}return p});
    if(!replaced&&!data.jogadores.some(p=>p.id===row.id))data.jogadores=[...data.jogadores,row];
    scheduleCachePersist(['jogadores']);
    activePlayersView?.refreshTable?.();
  }).catch(e=>{
    data.jogadores=data.jogadores.filter(p=>p.id!==tempId);
    if(queueRef&&queueRef===playerQueue&&queueIdx!=null&&queueRef.items[queueIdx]){
      queueRef.items[queueIdx].status='error';
    }
    const errMsg=isMissingTableError(e)?'Execute migration_jogadores_escalacoes.sql no SQL Editor do Supabase antes de salvar.':e.code==='23505'?'Esse jogador já está cadastrado neste clube.':(e.message||'Falha de conexão ao salvar no Supabase.');
    const label=payload.nome_popular||payload.nome_completo||'Jogador';
    bgSaveErrors=[...bgSaveErrors,{id:`bgerr-${++optimisticSeq}`,label,message:errMsg,payload:{...payload},queueRef,queueIdx}];
    renderBgErrors();
    notify(`Erro ao salvar "${label}" em segundo plano: ${errMsg}`,true);
    activePlayersView?.refreshTable?.();
    activePlayersView?.syncProgress?.();
  }).finally(()=>{
    pendingBgSaves=Math.max(0,pendingBgSaves-1);
    updateConnectionStatus();
  }));
  drainBgSaveQueue();
}
function retryBgPlayerSave(errId){
  const err=bgSaveErrors.find(e=>e.id===errId);
  if(!err)return;
  bgSaveErrors=bgSaveErrors.filter(e=>e.id!==errId);
  renderBgErrors();
  const dup=findDuplicatePlayerInClub(err.payload);
  if(dup){
    notify(`O jogador "${dup.nome_completo}" (${date(dup.data_nascimento)}) já está cadastrado no clube ${name('clubes',err.payload.clube_id)}.`,true);
    return;
  }
  const dupKey=findDuplicateLineupKeyInClub(err.payload);
  if(dupKey){
    notify(`Já existe "${dupKey.nome_popular}"${dupKey.numero_camisa!=null?` (#${dupKey.numero_camisa})`:''} cadastrado no clube ${name('clubes',err.payload.clube_id)}.`,true);
    return;
  }
  notify(`Reenviando "${err.label}" em segundo plano…`);
  enqueueBackgroundPlayerSave(err.payload,{queueRef:err.queueRef,queueIdx:err.queueIdx});
}
function loadBgFailedPlayer(errId){
  const err=bgSaveErrors.find(e=>e.id===errId);
  if(!err)return;
  bgSaveErrors=bgSaveErrors.filter(e=>e.id!==errId);
  renderBgErrors();
  page='cadastros';
  reg='jogadores';
  edit=null;
  image=err.payload.imagem??null;
  pendingFormRestore={...err.payload};
  if(err.queueRef&&err.queueRef===playerQueue&&err.queueIdx!=null&&playerQueue.items[err.queueIdx]){
    playerQueue.index=err.queueIdx;
  }
  render();
  notify(`Dados de "${err.label}" reabertos no formulário para revisão.`,true);
}
function saveNewPlayerInstant(payload,{auto=false}={}){
  const queueRef=playerQueue?.items?.length?playerQueue:null;
  const queueIdx=queueRef?queueRef.index:null;
  if(queueRef?.isBulk&&payload.clube_id){
    storeLastBulkPlayerPaste({clubId:payload.clube_id,signature:queueRef.signature});
  }
  edit=null;
  image=null;
  enqueueBackgroundPlayerSave(payload,{queueRef,queueIdx});
  if(queueRef){
    if(!auto)queueRef.autoSavedRun=0;
    const nextIdx=findNextUnsavedIndex(queueRef,queueIdx);
    if(nextIdx!==-1){
      queueRef.index=nextIdx;
      const nextPrefix=auto?'':'Jogador salvo! ';
      if(activePlayersView?.loadNextInPlace){
        activePlayersView.loadNextInPlace(nextPrefix,{auto});
        return;
      }
      playerQueueSavedPrefix=nextPrefix;
      render();
      return;
    }
    const totalDone=queueRef.items.length;
    const autoDone=queueRef.autoSavedTotal||0;
    playerQueue=null;
    if(activePlayersView?.finishBatchInPlace){
      activePlayersView.finishBatchInPlace(totalDone,autoDone);
      return;
    }
    render();
    const autoSummary=autoDone===totalDone?' automaticamente':autoDone>0?` (${autoDone} automaticamente)`:'';
    notify(`Lote concluído! Todos os ${totalDone} ${totalDone===1?'jogador foi salvo':'jogadores foram salvos'}${autoSummary}.`);
    (content.querySelector('form [data-quick-paste]')||content.querySelector('form input[name="nome_popular"]'))?.focus();
    return;
  }
  if(activePlayersView?.resetFormInPlace){
    activePlayersView.resetFormInPlace();
    return;
  }
  render();
  notify('Jogador salvo!');
}
const GAME_PAGE_SIZE=50, CLUB_PAGE_SIZE=20, PLAYER_PAGE_SIZE=50;
let gamePage=1, clubPage=1, playerPage=1, roundCamp='', clubStatsId='', playerClubFilter='', selectedPlayerIds=new Set(), lastSelectedPlayerId=null, clubSort={key:'media',dir:'desc'}, campSort={key:'media',dir:'desc'}, roundSort={key:'rodada',dir:'asc'}, clubPosSort={key:'pos',dir:'asc'}, playerSort={key:'nome_popular',dir:'asc'}, perfSort={key:'p',dir:'desc'};
let clubList={camp:'',season:'current',country:''}, clubView={camp:'',season:'current'}, clubCardPage=1, scorerSort={key:'gols',dir:'desc'};
let campViewId='', campTab='classificacao', campCardPage=1, campListFilter={country:''}, campStandingsState={season:'',round:'',autoRound:true,gamesScope:'round',futuresScope:'round'}, campLeaderFilter={season:'',club:'',pos:'',query:''};
let jogadoresTab='artilharia', jogadoresFilter={periodMode:'season',season:'current',year:'current',camp:'',playCountry:'',club:'',nationality:'',pos:'',query:''}, duplasMode='combined';
const names={danger:['Danger','Exclusões em massa que não podem ser desfeitas.'],home:['Visão geral','Acompanhe os indicadores da sua base de futebol.'],cadastros:['Cadastros','Gerencie campeonatos, clubes, estádios e jogadores.'],jogos:['Jogos','Consulte indicadores e registre partidas com escalações e gols.'],clubes:['Clubes','Escolha um clube para ver os resultados, a tabela, o elenco e o público.'],campeonato:['Campeonato','Escolha um campeonato para ver a classificação, artilharia, assistências e participações em gols.'],jogadores:['Jogadores','Rankings de artilharia, assistências, participação em gols e duplas de ataque.'],analise:['Análise de público','Compare clubes, campeonatos e rodadas.'],desempenho:['Desempenho','Classificação e indicadores de cada clube.']};
const tableIndexCache=new Map();
function get(t,id){
  if(!id)return undefined;
  const arr=data[t];
  if(!arr)return undefined;
  let entry=tableIndexCache.get(t);
  if(!entry||entry.arr!==arr||entry.len!==arr.length){
    const map=new Map();
    for(let i=0;i<arr.length;i++)map.set(arr[i].id,arr[i]);
    entry={arr,len:arr.length,map};
    tableIndexCache.set(t,entry);
  }
  return entry.map.get(id);
}
const name=(t,id)=>get(t,id)?.nome??'—', playerName=id=>get('jogadores',id)?.nome_popular??'—', date=v=>v?v.split('-').reverse().join('/'):'—';
function gameClubName(j,side){
  if(!j)return '—';
  const id=side==='casa'?j.casa_id:j.fora_id;
  if(id)return name('clubes',id);
  const raw=side==='casa'?j.casa_nome:j.fora_nome;
  return String(raw??'').trim()||'—';
}
function gameSideKey(j,side){
  if(!j)return '';
  const id=side==='casa'?j.casa_id:j.fora_id;
  if(id)return `id:${id}`;
  const raw=side==='casa'?j.casa_nome:j.fora_nome;
  const k=normalizePlayerKey(raw);
  return k?`nome:${k}`:'';
}
function gameStadiumName(j){
  if(!j)return '—';
  if(j.estadio_id)return name('estadios',j.estadio_id);
  return String(j.estadio_nome??'').trim()||'—';
}
function gameWinnerLabel(j){
  if(!j)return '—';
  const gc=Number(j.gols_casa),gf=Number(j.gols_fora);
  if(gc>gf)return gameClubName(j,'casa');
  if(gf>gc)return gameClubName(j,'fora');
  return 'Empate';
}
function isValidImageSrc(v){return Boolean(v&&/^(?:data:image\/(?:png|jpeg|webp);base64,|https?:\/\/)/i.test(v))}
function img(x){return isValidImageSrc(x?.imagem)?`<img src="${esc(x.imagem)}" alt="" class="logo-sticker" referrerpolicy="no-referrer">`:''}
function lazyImg(x,tableName){
  if(!x)return '';
  const src=x.imagem!==undefined?x.imagem:imageCache.get(`${tableName}:${x.id}`);
  if(isValidImageSrc(src))return `<img src="${esc(src)}" alt=""${tableName==='jogadores'?' class="player-sticker"':''} referrerpolicy="no-referrer">`;
  if(hasImageLoaded(tableName,x.id))return '';
  return `<span class="lazy-img-slot" data-lazy-img="${esc(tableName)}:${esc(x.id)}" aria-hidden="true"></span>`;
}
function dateTime(v){if(!v)return '—';const d=new Date(v);if(Number.isNaN(d.getTime()))return '—';return d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).replace(', ',' ')}
let toastTimer=null;
function showToast(m,error=false){
  let el=document.getElementById('toast');
  if(!m){
    if(el)el.hidden=true;
    if(toastTimer){clearTimeout(toastTimer);toastTimer=null}
    return;
  }
  if(!el){
    el=document.createElement('div');
    el.id='toast';
    el.className='toast';
    el.setAttribute('aria-live','polite');
    document.body.append(el);
  }
  el.setAttribute('role',error?'alert':'status');
  el.classList.toggle('error',error);
  el.innerHTML=`<span class="toast-text">${esc(m)}</span><button type="button" class="toast-close" aria-label="Fechar aviso">×</button>`;
  el.querySelector('.toast-close').onclick=()=>{el.hidden=true;if(toastTimer){clearTimeout(toastTimer);toastTimer=null}};
  el.hidden=false;
  if(toastTimer)clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{el.hidden=true;toastTimer=null},error?6500:4500);
}
function notify(m,error=false){
  let el=$('#notice');
  el.textContent=m;
  el.hidden=!m;
  el.classList.toggle('error',error);
  if(!m){showToast('');return}
  const rect=el.getBoundingClientRect();
  if(rect.bottom<20||rect.top>window.innerHeight)showToast(m,error);
}
function editGameHref(gameId){return `/jogos/editar/${encodeURIComponent(gameId)}`}
function openGameEdit(gameId,focusField='',{preserveReturn=false}={}){
  const g=get('jogos',gameId);
  if(!g||g._pending)return;
  if(!preserveReturn){
    const fromInsertForm=page==='jogos'&&jogosView==='form'&&!edit;
    returnToGameFormAfterEdit=fromInsertForm;
    editingBatchItemIndex=null;
  }
  page='jogos';
  jogosView='form';
  edit=gameId;
  image=null;
  notify('');
  render();
  if(focusField){
    const target=content.querySelector(`form input[name="${focusField}"]`);
    if(target){target.focus();target.select?.();target.scrollIntoView?.({block:'center',behavior:'smooth'});return}
  }
  window.scrollTo({top:0,behavior:'smooth'});
}
function bindConflictEditLinks(root){
  if(!root)return;
  root.querySelectorAll('a[data-edit-game]').forEach(a=>{
    a.onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
      e.preventDefault();
      openGameEdit(a.dataset.editGame,a.dataset.focusPos||'');
    };
  });
}
function notifyWithLinks(m,links=[],error=false){
  let el=$('#notice');
  if(!m){notify('',false);return}
  const uniqueLinks=[];
  const seen=new Set();
  for(const item of links){
    if(!item?.gameId||seen.has(item.gameId))continue;
    seen.add(item.gameId);
    uniqueLinks.push(item);
  }
  el.hidden=false;
  el.classList.toggle('error',error);
  const linksHtml=uniqueLinks.length
    ?`<div class="notice-links">${uniqueLinks.map(item=>`<a class="conflict-edit-link" href="${editGameHref(item.gameId)}" data-edit-game="${esc(item.gameId)}" data-focus-pos="${esc(item.focusField||'')}">${esc(item.label)}</a>`).join('')}</div>`
    :'';
  el.innerHTML=`<div>${esc(m)}</div>${linksHtml}`;
  bindConflictEditLinks(el);
  const rect=el.getBoundingClientRect();
  if(rect.bottom<20||rect.top>window.innerHeight)showToast(m,error);
}
function positionRoundKey(rodada){
  const raw=String(rodada??'').trim();
  const m=raw.match(/^(?:rodada\s*)?0*(\d+)[ªº°]?$/i);
  if(m)return String(Number(m[1]));
  return roundKey(raw);
}
function parseValidPosition(val){
  if(val===null||val===undefined||val==='')return null;
  const n=Number(val);
  return Number.isInteger(n)&&n>=1?n:null;
}
function championshipClubLimit(campId,gameDate='',{casa_id=null,fora_id=null,casa_nome='',fora_nome='',editId=null}={}){
  const camp=get('campeonatos',campId);
  if(!camp)return null;
  const seasonKey=gameDate?canonicalSeasonKey(seasonOf(gameDate,camp)):'';
  const collectSeason=(targetSeasonKey,includeFormClubs=false)=>{
    const keys=new Set();
    const clubGameCounts=new Map();
    const addClub=(id,rawName,countGame=false)=>{
      const k=id?`id:${id}`:(rawName&&normalizePlayerKey(rawName)?`name:${normalizePlayerKey(rawName)}`:'');
      if(!k)return;
      keys.add(k);
      if(countGame)clubGameCounts.set(k,(clubGameCounts.get(k)||0)+1);
    };
    let realizedCount=0;
    for(const j of (data.jogos||[])){
      if(j.campeonato_id!==campId)continue;
      if(targetSeasonKey&&canonicalSeasonKey(gameSeason(j))!==targetSeasonKey)continue;
      const isEdited=Boolean(includeFormClubs&&editId&&j.id===editId);
      if(!isEdited){
        realizedCount++;
        addClub(j.casa_id,j.casa_nome,!isGamePostponed(j));
        addClub(j.fora_id,j.fora_nome,!isGamePostponed(j));
      }
    }
    let futuresCount=0;
    for(const jf of (data.jogos_futuros||[])){
      if(jf.campeonato_id!==campId)continue;
      if(targetSeasonKey&&canonicalSeasonKey(jf.temporada)!==targetSeasonKey)continue;
      futuresCount++;
      addClub(jf.casa_id,jf.casa_nome||null,false);
      addClub(jf.fora_id,jf.fora_nome||null,false);
    }
    if(includeFormClubs){
      addClub(casa_id,casa_nome,true);
      addClub(fora_id,fora_nome,true);
    }
    const maxClubGames=clubGameCounts.size?Math.max(...clubGameCounts.values()):0;
    return {count:keys.size,realizedCount,futuresCount,maxClubGames};
  };

  const current=collectSeason(seasonKey,true);
  const otherSeasonSet=new Set();
  for(const j of (data.jogos||[])){
    if(j.campeonato_id!==campId)continue;
    const sk=canonicalSeasonKey(gameSeason(j));
    if(sk&&sk!==seasonKey)otherSeasonSet.add(sk);
  }
  for(const jf of (data.jogos_futuros||[])){
    if(jf.campeonato_id!==campId)continue;
    const sk=canonicalSeasonKey(jf.temporada);
    if(sk&&sk!==seasonKey)otherSeasonSet.add(sk);
  }
  const prevSeasons=[...otherSeasonSet].sort((a,b)=>b.localeCompare(a,'pt-BR',{numeric:true}));
  let prevSeasonCount=0;
  for(const sk of prevSeasons){
    const info=collectSeason(sk,false);
    if(info.count>=2){prevSeasonCount=info.count;break}
  }

  const sameCountryCount=(data.clubes||[]).filter(c=>normalizeText(c.pais)===normalizeText(camp.pais)).length;
  const isReasonableAgainstPrev=!prevSeasonCount||current.count>=Math.max(4,Math.floor(prevSeasonCount*0.75));
  const seasonHasFullField=(current.futuresCount>0&&current.count>=4&&isReasonableAgainstPrev)
    ||(current.maxClubGames>=2&&current.count>=4&&isReasonableAgainstPrev);

  if(seasonHasFullField)return current.count;
  if(prevSeasonCount>=2)return Math.max(current.count,prevSeasonCount);
  if(sameCountryCount>=2)return Math.max(current.count,sameCountryCount);
  if(current.count>=2&&(current.futuresCount>0||current.maxClubGames>=2))return current.count;
  return null;
}
function gamePositionScope(campId,gameDate,rodada){
  if(!campId||!gameDate||!/^\d{4}-\d{2}/.test(String(gameDate)))return null;
  const rKey=positionRoundKey(rodada);
  if(!rKey)return null;
  const season=seasonOf(String(gameDate),get('campeonatos',campId));
  return {campId,season,rKey,key:`${campId}|${season}|${rKey}`};
}
function findPositionConflictsForGame({campeonato_id,data:gameDate,rodada,casa_id,fora_id,posicao_casa,posicao_fora,editId=null},games=realizedGames()){
  const posCasa=parseValidPosition(posicao_casa);
  const posFora=parseValidPosition(posicao_fora);
  const sameGame=posCasa!==null&&posFora!==null&&posCasa===posFora;
  const scope=gamePositionScope(campeonato_id,gameDate,rodada);
  const entries=[];
  if(scope&&(posCasa!==null||posFora!==null)){
    for(const j of games){
      if(j.id===editId||isGamePostponed(j))continue;
      const otherScope=gamePositionScope(j.campeonato_id,j.data,j.rodada);
      if(!otherScope||otherScope.key!==scope.key)continue;
      const otherCasa=parseValidPosition(j.posicao_casa);
      const otherFora=parseValidPosition(j.posicao_fora);
      const sides=[['casa',posCasa,casa_id],['fora',posFora,fora_id]];
      const otherSides=[['casa',otherCasa,j.casa_id],['fora',otherFora,j.fora_id]];
      for(const [side,pos,clubId] of sides){
        if(pos===null)continue;
        for(const [otherSide,otherPos,otherClubId] of otherSides){
          if(otherPos===pos){
            entries.push({side,pos,clubId,otherGame:j,otherSide,otherClubId,season:scope.season,round:String(rodada??'').trim()});
          }
        }
      }
    }
  }
  return {sameGame,posCasa,posFora,season:scope?.season||'',roundKey:scope?.rKey||'',entries};
}
function findAllPositionConflicts(games=realizedGames()){
  const buckets=new Map();
  for(const j of games){
    if(isGamePostponed(j))continue;
    const scope=gamePositionScope(j.campeonato_id,j.data,j.rodada);
    if(!scope)continue;
    const roundLabel=String(j.rodada??'').trim();
    const pairs=[
      ['casa',parseValidPosition(j.posicao_casa),j.casa_id],
      ['fora',parseValidPosition(j.posicao_fora),j.fora_id]
    ];
    for(const [side,pos,clubId] of pairs){
      if(pos===null)continue;
      const bucketKey=`${scope.key}|${pos}`;
      let bucket=buckets.get(bucketKey);
      if(!bucket){
        bucket={
          campId:scope.campId,
          campName:name('campeonatos',scope.campId),
          season:scope.season,
          roundKey:scope.rKey,
          roundLabel,
          pos,
          entries:[]
        };
        buckets.set(bucketKey,bucket);
      }
      bucket.entries.push({game:j,side,clubId,clubName:clubId?name('clubes',clubId):gameClubName(j,side)});
    }
  }
  return [...buckets.values()]
    .filter(b=>b.entries.length>1)
    .sort((a,b)=>a.campName.localeCompare(b.campName,'pt-BR')
      ||b.season.localeCompare(a.season,'pt-BR')
      ||a.roundKey.localeCompare(b.roundKey,'pt-BR',{numeric:true})
      ||a.pos-b.pos);
}
let positionConflictsCollapsed=false;
function renderPositionConflicts(){
  const el=$('#position-conflicts');
  if(!el)return;
  const conflicts=findAllPositionConflicts(realizedGames());
  if(!conflicts.length){
    el.hidden=true;
    el.innerHTML='';
    return;
  }
  el.hidden=false;
  const countLabel=`${conflicts.length} ${conflicts.length===1?'conflito encontrado':'conflitos encontrados'}`;
  const listHtml=positionConflictsCollapsed?'':`<div class="position-conflicts-list">${conflicts.map(c=>{
    const byGame=new Map();
    for(const entry of c.entries){
      let rec=byGame.get(entry.game.id);
      if(!rec){rec={game:entry.game,clubs:[],focusField:entry.side==='casa'?'posicao_casa':'posicao_fora'};byGame.set(entry.game.id,rec)}
      rec.clubs.push(entry.clubName);
    }
    const linksHtml=[...byGame.values()].map(rec=>{
      const g=rec.game;
      const matchLabel=`${gameClubName(g,'casa')} x ${gameClubName(g,'fora')} (${date(g.data)})`;
      const clubsLabel=rec.clubs.join(' e ');
      if(g._pending){
        return `<span class="conflict-edit-link">Salvando… ${esc(matchLabel)} — ${esc(clubsLabel)}</span>`;
      }
      const isCurrent=page==='jogos'&&edit===g.id;
      return `<a class="conflict-edit-link${isCurrent?' is-current':''}" href="${editGameHref(g.id)}" data-edit-game="${esc(g.id)}" data-focus-pos="${esc(rec.focusField)}">Editar: ${esc(matchLabel)} — ${esc(clubsLabel)}${isCurrent?' (editando)':''}</a>`;
    }).join('');
    return `<div class="position-conflict-item"><div class="position-conflict-meta">${esc(c.campName)} · ${esc(c.season)} · Rodada ${esc(c.roundLabel)} · <em>${c.pos}º lugar duplicado</em></div><div class="position-conflict-links">${linksHtml}</div></div>`;
  }).join('')}</div>`;
  el.innerHTML=`<div class="position-conflicts-head"><div class="position-conflicts-title"><strong>Posições duplicadas na tabela (${countLabel})</strong><span>Na mesma rodada, temporada e campeonato não podem existir dois clubes na mesma posição. Clique no link para editar os jogos:</span></div><button type="button" class="secondary position-conflicts-toggle" data-toggle-pos-conflicts>${positionConflictsCollapsed?`Mostrar conflitos (${conflicts.length})`:'Ocultar lista'}</button></div>${listHtml}`;
  el.querySelector('[data-toggle-pos-conflicts]').onclick=()=>{
    positionConflictsCollapsed=!positionConflictsCollapsed;
    renderPositionConflicts();
  };
  bindConflictEditLinks(el);
}
function isoDaysBetween(fromIso,toIso){
  if(!fromIso||!toIso)return 0;
  const [fy,fm,fd]=String(fromIso).slice(0,10).split('-').map(Number);
  const [ty,tm,td]=String(toIso).slice(0,10).split('-').map(Number);
  if(!fy||!fm||!fd||!ty||!tm||!td)return 0;
  return Math.floor((Date.UTC(ty,tm-1,td)-Date.UTC(fy,fm-1,fd))/86400000);
}
function isClosedGatesGame(j){return Boolean(j?.portoes_fechados)}
function getOverdueGames(today=todayIso()){
  const filled=gamesWithLineupSet();
  const out=[];
  for(const j of data.jogos||[]){
    if(!j||j._pending||!j.data||j.data>=today)continue;
    if(isGamePostponed(j,filled))continue;
    const missingLineup=!filled.has(j.id);
    const hasUnregisteredOrNoSquadClub=!sideRequiresLineup(j.campeonato_id,j.casa_id)||!sideRequiresLineup(j.campeonato_id,j.fora_id);
    const attendanceEmpty=j.publico==null;
    const attendanceZero=!attendanceEmpty&&Number(j.publico)===0;
    const missingAttendance=!isClosedGatesGame(j)&&!hasUnregisteredOrNoSquadClub&&(attendanceEmpty||attendanceZero);
    if(!missingLineup&&!missingAttendance)continue;
    const reasons=[];
    if(missingLineup)reasons.push('Sem escalação');
    if(missingAttendance)reasons.push(attendanceEmpty?'Sem público':'Sem público (0)');
    out.push({
      kind:'realized',
      key:j.id,
      game:j,
      sortDate:j.data,
      missingLineup,
      missingAttendance,
      isPostponedOverdue:false,
      reasons,
      daysLate:Math.max(1,isoDaysBetween(j.data,today))
    });
  }
  for(const it of postponedItems(filled)){
    const est=String(it.data_estimada||'').slice(0,10);
    if(!est||est>=today)continue;
    if(it.record?._pending)continue;
    out.push({
      kind:'postponed',
      key:`postponed:${it.source}:${it.id}`,
      postponed:it,
      game:{
        id:it.id,
        data:est,
        campeonato_id:it.campeonato_id,
        rodada:it.rodada,
        casa_id:it.casa_id,
        fora_id:it.fora_id,
        casa_nome:it.casa_nome||'',
        fora_nome:it.fora_nome||''
      },
      sortDate:est,
      missingLineup:false,
      missingAttendance:false,
      isPostponedOverdue:true,
      reasons:['Jogo adiado já ocorreu · ainda não preenchido'],
      daysLate:Math.max(1,isoDaysBetween(est,today))
    });
  }
  return out.sort((a,b)=>a.sortDate.localeCompare(b.sortDate)||a.key.localeCompare(b.key));
}
const OVERDUE_POPUP_STORAGE_KEY='pd-overdue-popup-v1';
let overduePopupCheckedOnAccess=false;
function readOverduePopupState(){
  try{
    const raw=JSON.parse(localStorage.getItem(OVERDUE_POPUP_STORAGE_KEY)||'{}');
    return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
  }catch{return {}}
}
function writeOverduePopupState(state){
  try{localStorage.setItem(OVERDUE_POPUP_STORAGE_KEY,JSON.stringify(state||{}))}catch{}
}
function evaluateOverduePopup(overdue,prevState,today=todayIso()){
  const nextState={};
  const triggeredFirst=[];
  const triggeredWeek=[];
  for(const item of overdue){
    const id=item.key||item.game.id;
    const prev=prevState&&prevState[id]&&typeof prevState[id]==='object'?prevState[id]:null;
    if(!prev||!prev.firstShownAt){
      triggeredFirst.push(item);
      nextState[id]={firstShownAt:today,weekShownAt:null};
    }else if(!prev.weekShownAt&&isoDaysBetween(prev.firstShownAt,today)>=7&&item.daysLate>=7){
      triggeredWeek.push(item);
      nextState[id]={firstShownAt:prev.firstShownAt,weekShownAt:today};
    }else{
      nextState[id]={firstShownAt:prev.firstShownAt,weekShownAt:prev.weekShownAt||null};
    }
  }
  return {
    nextState,
    triggeredFirst,
    triggeredWeek,
    shouldPopup:triggeredFirst.length>0||triggeredWeek.length>0
  };
}
function updateOverdueNotificationUI(){
  const btn=$('#notif-btn');
  const badge=$('#notif-badge');
  if(!btn||!badge)return;
  const overdue=getOverdueGames();
  const count=overdue.length;
  const postponedCount=overdue.filter(it=>it.isPostponedOverdue).length;
  btn.classList.toggle('has-alerts',count>0);
  badge.hidden=count===0;
  badge.textContent=count>99?'99+':String(count);
  let label='Notificações · nenhum jogo atrasado';
  if(count){
    if(postponedCount===count){
      label=`${count} ${count===1?'jogo adiado já ocorreu e ainda não foi preenchido':'jogos adiados já ocorreram e ainda não foram preenchidos'} — clique para ver`;
    }else if(postponedCount>0){
      label=`${count} jogos pendentes (incluindo ${postponedCount} ${postponedCount===1?'jogo adiado que já ocorreu':'jogos adiados que já ocorreram'}) — clique para ver`;
    }else{
      label=`${count} ${count===1?'jogo atrasado':'jogos atrasados'} (sem escalação ou sem público) — clique para ver`;
    }
  }
  btn.title=label;
  btn.setAttribute('aria-label',label);
}
function openOverdueGamesDialog({autoTriggered=false,triggeredMap=null}={}){
  document.querySelector('#overdue-games-dialog')?.remove();
  const overdue=getOverdueGames();
  const dialog=document.createElement('dialog');
  dialog.id='overdue-games-dialog';
  dialog.className='overdue-dialog';
  const trigMap=triggeredMap||new Map();
  const ordered=overdue.slice().sort((a,b)=>{
    const ta=trigMap.has(a.key)?0:1;
    const tb=trigMap.has(b.key)?0:1;
    return ta-tb||a.sortDate.localeCompare(b.sortDate)||a.key.localeCompare(b.key);
  });
  const hasMissingAttendance=ordered.some(it=>it.missingAttendance);
  const hasMissingLineup=ordered.some(it=>it.missingLineup);
  const hasPostponedOverdue=ordered.some(it=>it.isPostponedOverdue);
  const hasRealizedOverdue=hasMissingAttendance||hasMissingLineup;
  const countText=`${fmt(ordered.length)} ${ordered.length===1?'jogo pendente':'jogos pendentes'}`;
  let subtitle='';
  if(!ordered.length){
    subtitle='Todos os jogos realizados e adiados com data estimada anterior a hoje já estão preenchidos.';
  }else if(hasPostponedOverdue&&!hasRealizedOverdue){
    subtitle=autoTriggered
      ? 'Jogos adiados cuja data estimada já passou e ainda não foram preenchidos.'
      : `${countText} de Jogos Adiados cuja data estimada já passou e aguardam preenchimento.`;
  }else if(hasPostponedOverdue&&hasRealizedOverdue){
    subtitle=autoTriggered
      ? 'Há jogos realizados pendentes (sem escalação/público) e jogos adiados cuja data estimada já passou sem preenchimento.'
      : `${countText} aguardando preenchimento (jogos realizados incompletos e jogos adiados que já ocorreram).`;
  }else{
    subtitle=autoTriggered
      ? 'Jogos realizados em data anterior a hoje que ainda estão sem escalação ou com público igual a 0.'
      : `${countText} com data anterior a hoje aguardando preenchimento de escalação ou público.`;
  }

  const listHtml=ordered.length
    ? `<div class="overdue-list">${ordered.map(it=>{
        const g=it.game;
        const trig=trigMap.get(it.key)||'';
        const isPost=it.kind==='postponed';
        const matchLabel=isPost
          ? `${gameClubName(g,'casa')} × ${gameClubName(g,'fora')}`
          : `${gameClubName(g,'casa')} ${fmt(g.gols_casa)} × ${fmt(g.gols_fora)} ${gameClubName(g,'fora')}`;
        const campLabel=g.campeonato_id?name('campeonatos',g.campeonato_id):'Campeonato';
        const daysLabel=it.daysLate===1?'há 1 dia':`há ${fmt(it.daysLate)} dias`;
        const dateMeta=isPost?`Data estimada: ${date(g.data)} (${daysLabel})`:`${date(g.data)} (${daysLabel})`;
        const focusField=!it.missingLineup&&it.missingAttendance?'publico':'';
        const trigTag=trig==='week'
          ? '<span class="overdue-tag is-week">Lembrete (+7 dias)</span>'
          : trig==='first'
            ? '<span class="overdue-tag is-new">Novo aviso</span>'
            : '';
        const reasonTags=it.reasons.map(r=>`<span class="overdue-tag${isPost?' is-postponed':''}">${esc(r)}</span>`).join('');
        const actionBtn=isPost
          ? `<button type="button" data-overdue-postponed-source="${esc(it.postponed.source)}" data-overdue-postponed-id="${esc(it.postponed.id)}">Informar jogo</button>`
          : `<button type="button" data-overdue-edit="${esc(g.id)}" data-overdue-focus="${esc(focusField)}">Editar jogo</button>`;
        return `<div class="overdue-item${trig?' is-triggered':''}">
          <div class="overdue-item-main">
            <div class="overdue-item-title">${esc(matchLabel)}</div>
            <div class="overdue-item-meta"><span>${esc(campLabel)}</span><span>·</span><span>Rodada ${esc(g.rodada||'—')}</span><span>·</span><span>${esc(dateMeta)}</span></div>
            <div class="overdue-badges">${trigTag}${reasonTags}</div>
          </div>
          <div class="overdue-item-actions">
            ${actionBtn}
          </div>
        </div>`;
      }).join('')}</div>`
    : '<div class="empty">Tudo em dia! Nenhum jogo atrasado no momento.</div>';

  dialog.innerHTML=`
    <div class="dialog-header">
      <div>
        <h2>${autoTriggered?`Jogos pendentes (${fmt(ordered.length)})`:'Notificações · Jogos pendentes'}</h2>
        <p>${esc(subtitle)}</p>
      </div>
      <button type="button" class="secondary dialog-close" aria-label="Fechar">×</button>
    </div>
    ${listHtml}
    <div class="overdue-dialog-footer">
      <div class="actions" style="margin:0">
        ${hasPostponedOverdue?'<button type="button" class="secondary" data-go-postponed>Ver em Jogos Adiados</button>':''}
        ${hasMissingAttendance?'<button type="button" class="secondary" data-go-zero-attendance>Ver sem público em Jogos</button>':''}
        ${hasMissingLineup?'<button type="button" class="secondary" data-go-no-lineup>Ver sem escalação em Jogos</button>':''}
      </div>
      <button type="button" class="secondary" data-close-overdue>Fechar</button>
    </div>
  `;
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove());
  dialog.querySelector('.dialog-close').onclick=()=>dialog.close();
  dialog.querySelector('[data-close-overdue]').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.querySelectorAll('[data-overdue-edit]').forEach(btn=>{
    btn.onclick=()=>{
      const gid=btn.dataset.overdueEdit;
      const focusField=btn.dataset.overdueFocus||'';
      dialog.close();
      openGameEdit(gid,focusField);
    };
  });
  dialog.querySelectorAll('[data-overdue-postponed-id]').forEach(btn=>{
    btn.onclick=()=>{
      const src=btn.dataset.overduePostponedSource;
      const pid=btn.dataset.overduePostponedId;
      dialog.close();
      if(src==='jogos_futuros'){
        const jf=get('jogos_futuros',pid);
        if(jf){
          page='jogos';
          openFutureGameForm(jf,'adiados');
        }
      }else{
        openGameEdit(pid);
      }
    };
  });
  dialog.querySelector('[data-go-postponed]')?.addEventListener('click',()=>{
    dialog.close();
    page='jogos';jogosView='list';jogosTab='adiados';edit=null;image=null;
    postponedPage=1;
    render();
  });
  dialog.querySelector('[data-go-zero-attendance]')?.addEventListener('click',()=>{
    dialog.close();
    page='jogos';jogosView='list';jogosTab='realizados';edit=null;image=null;
    jogosAutoRound=false;
    filter={camp:'',year:'',club:'',round:'',metric:'media',lineup:'all',attendance:'zero'};
    gamePage=1;
    render();
  });
  dialog.querySelector('[data-go-no-lineup]')?.addEventListener('click',()=>{
    dialog.close();
    page='jogos';jogosView='list';jogosTab='realizados';edit=null;image=null;
    jogosAutoRound=false;
    filter={camp:'',year:'',club:'',round:'',metric:'media',lineup:'without',attendance:'all'};
    gamePage=1;
    render();
  });
  dialog.showModal();
}
function maybeShowOverduePopupOnAccess(){
  if(overduePopupCheckedOnAccess)return;
  overduePopupCheckedOnAccess=true;
  const overdue=getOverdueGames();
  updateOverdueNotificationUI();
  const prevState=readOverduePopupState();
  const evalRes=evaluateOverduePopup(overdue,prevState,todayIso());
  writeOverduePopupState(evalRes.nextState);
  if(!evalRes.shouldPopup)return;
  if(document.querySelector('dialog[open]'))return;
  const triggeredMap=new Map();
  for(const it of evalRes.triggeredFirst)triggeredMap.set(it.key||it.game.id,'first');
  for(const it of evalRes.triggeredWeek)triggeredMap.set(it.key||it.game.id,'week');
  openOverdueGamesDialog({autoTriggered:true,triggeredMap});
}
$('#notif-btn')?.addEventListener('click',()=>openOverdueGamesDialog({autoTriggered:false}));
function theme(v){document.documentElement.dataset.theme=v;localStorage.setItem('pd-theme',v);$('#theme').value=v}theme(localStorage.getItem('pd-theme')==='light'?'light':'dark');$('#theme').onchange=e=>theme(e.target.value);
function setSidebarPinned(pinned){
  document.documentElement.dataset.sidebar=pinned?'pinned':'auto';
  try{localStorage.setItem('pd-sidebar-pinned',pinned?'1':'0')}catch{}
  const btn=$('#sidebar-pin');
  if(btn){
    btn.setAttribute('aria-pressed',String(pinned));
    btn.textContent=pinned?'Fixado · soltar':'Fixar';
    btn.title=pinned?'Desafixar para recolher automaticamente ao tirar o mouse':'Fixar menu lateral aberto';
  }
}
setSidebarPinned(localStorage.getItem('pd-sidebar-pinned')==='1');
$('#sidebar-pin')?.addEventListener('click',()=>{
  const next=document.documentElement.dataset.sidebar!=='pinned';
  setSidebarPinned(next);
  if(!next)$('#sidebar-pin').blur();
});
function isMissingTableError(error){return Boolean(error&&(error.code==='42P01'||error.code==='PGRST205'||/does not exist|Could not find the table/i.test(error.message||'')))}
function isMissingColumnError(error){return Boolean(error&&(error.code==='42703'||error.code==='PGRST204'||/column .* does not exist|schema cache/i.test(error.message||'')))}
function schemaNoticeMessage(){
  const msgs=[];
  if(schemaPending)msgs.push('Execute o arquivo migration_jogadores_escalacoes.sql no SQL Editor do Supabase para habilitar jogadores, escalações e posições.');
  if(futureSchemaPending)msgs.push('Execute o arquivo migration_jogos_futuros_fases.sql no SQL Editor do Supabase para habilitar formatos/fases de campeonatos, jogos futuros e jogos adiados.');
  if(assistSchemaPending)msgs.push('Execute o arquivo migration_assistencias.sql no SQL Editor do Supabase para habilitar o registro de assistências.');
  return msgs.join('\n');
}
const LAZY_IMAGE_TABLES=new Set(['jogadores','estadios']);
const TABLE_FETCH_CONFIG={
  jogadores:{select:'id,user_id,nome_popular,nome_completo,posicao,data_nascimento,nacionalidade,valor_mercado,clube_id,numero_camisa,created_at',pageSize:1000},
  estadios:{select:'id,user_id,nome,pais,clube_id,capacidade',pageSize:1000},
  jogo_jogadores:{select:'id,jogo_id,clube_id,jogador_id,lado,tipo,substituido,ordem,numero_camisa',pageSize:1000},
  jogo_gols:{select:'id,jogo_id,clube_id,jogador_id,lado,gols',pageSize:1000},
  jogo_assistencias:{select:'id,jogo_id,clube_id,jogador_id,lado,assistencias',pageSize:1000},
  jogo_gol_eventos:{select:'id,jogo_id,clube_id,lado,autor_id,assistente_id,ordem',pageSize:1000}
};
const IDB_NAME='pd-cache-v1', IDB_VERSION=3;
let idbPromise=null;
function openCacheDb(){
  if(typeof indexedDB==='undefined')return Promise.resolve(null);
  if(idbPromise)return idbPromise;
  idbPromise=new Promise(resolve=>{
    try{
      const req=indexedDB.open(IDB_NAME,IDB_VERSION);
      req.onupgradeneeded=e=>{
        const dbInst=req.result;
        if(!dbInst.objectStoreNames.contains('tables'))dbInst.createObjectStore('tables');
        const imgStore=dbInst.objectStoreNames.contains('images')
          ? req.transaction.objectStore('images')
          : dbInst.createObjectStore('images');
        if(e.oldVersion>0&&e.oldVersion<3){
          const cur=imgStore.openKeyCursor();
          cur.onsuccess=()=>{
            const c=cur.result;
            if(!c)return;
            if(String(c.key).startsWith('jogadores:'))imgStore.delete(c.key);
            c.continue();
          };
        }
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>resolve(null);
    }catch{resolve(null)}
  });
  return idbPromise;
}
async function idbReadAllTables(){
  const dbInst=await openCacheDb();
  if(!dbInst)return null;
  return new Promise(resolve=>{
    try{
      const tx=dbInst.transaction('tables','readonly');
      const store=tx.objectStore('tables');
      const out={};
      let foundAny=false;
      for(const t of tables){
        const r=store.get(t);
        r.onsuccess=()=>{
          if(Array.isArray(r.result)){out[t]=r.result;if(r.result.length)foundAny=true}
          else out[t]=[];
        };
      }
      tx.oncomplete=()=>resolve(foundAny?out:null);
      tx.onerror=()=>resolve(null);
      tx.onabort=()=>resolve(null);
    }catch{resolve(null)}
  });
}
function stripLazyImageForCache(t,rows){
  if(!LAZY_IMAGE_TABLES.has(t))return rows.filter(r=>!r._pending);
  return rows.filter(r=>!r._pending).map(r=>{
    if(!Object.prototype.hasOwnProperty.call(r,'imagem'))return r;
    const {imagem,...rest}=r;
    return rest;
  });
}
let cachePersistTimer=null;
const pendingCacheTables=new Set();
function scheduleCachePersist(tableNames=tables){
  for(const t of tableNames)if(tables.includes(t))pendingCacheTables.add(t);
  if(cachePersistTimer)return;
  cachePersistTimer=setTimeout(async()=>{
    cachePersistTimer=null;
    const list=[...pendingCacheTables];
    pendingCacheTables.clear();
    if(!list.length)return;
    const dbInst=await openCacheDb();
    if(!dbInst)return;
    try{
      const tx=dbInst.transaction('tables','readwrite');
      const store=tx.objectStore('tables');
      for(const t of list){
        store.put(stripLazyImageForCache(t,data[t]||[]),t);
      }
    }catch{}
  },160);
}
async function idbGetImages(tableName,ids){
  const result=new Map();
  const dbInst=await openCacheDb();
  if(!dbInst||!ids.length)return result;
  return new Promise(resolve=>{
    try{
      const tx=dbInst.transaction('images','readonly');
      const store=tx.objectStore('images');
      for(const id of ids){
        const key=`${tableName}:${id}`;
        const r=store.get(key);
        r.onsuccess=()=>{
          if(r.result!==undefined)result.set(id,r.result);
        };
      }
      tx.oncomplete=()=>resolve(result);
      tx.onerror=()=>resolve(result);
      tx.onabort=()=>resolve(result);
    }catch{resolve(result)}
  });
}
async function idbPutImages(entries){
  if(!entries.length)return;
  const dbInst=await openCacheDb();
  if(!dbInst)return;
  try{
    const tx=dbInst.transaction('images','readwrite');
    const store=tx.objectStore('images');
    for(const [key,val] of entries)store.put(val??null,key);
  }catch{}
}
async function idbDeleteImages(tableName,ids){
  if(!ids.length)return;
  const dbInst=await openCacheDb();
  if(!dbInst)return;
  try{
    const tx=dbInst.transaction('images','readwrite');
    const store=tx.objectStore('images');
    for(const id of ids)store.delete(`${tableName}:${id}`);
  }catch{}
}

const imageCache=new Map();
const inFlightImagePromises=new Map();
function hasImageLoaded(tableName,id){return imageCache.has(`${tableName}:${id}`)}
function cacheImageLocally(tableName,id,imgVal){
  if(!LAZY_IMAGE_TABLES.has(tableName)||!id||String(id).startsWith('temp-'))return;
  const normalized=imgVal??null;
  const key=`${tableName}:${id}`;
  imageCache.set(key,normalized);
  const rec=get(tableName,id);
  if(rec)rec.imagem=normalized;
  idbPutImages([[key,normalized]]);
}
function hydrateLazyImages(tableName,ids){
  if(!content||!ids.length)return;
  for(const id of ids){
    const key=`${tableName}:${id}`;
    const src=imageCache.get(key);
    const valid=isValidImageSrc(src);
    content.querySelectorAll(`[data-lazy-img="${CSS.escape(key)}"]`).forEach(slot=>{
      if(valid){
        const el=document.createElement('img');
        el.src=src;el.alt='';el.referrerPolicy='no-referrer';
        if(tableName==='jogadores')el.className='player-sticker';
        slot.replaceWith(el);
      }else{
        slot.remove();
      }
    });
    if(tableName==='jogadores'&&valid){
      content.querySelectorAll(`[data-lazy-avatar="${CSS.escape(id)}"]`).forEach(slot=>{
        slot.classList.remove('is-initials');
        slot.classList.add('has-photo');
        slot.removeAttribute('aria-hidden');
        slot.removeAttribute('data-lazy-avatar');
        slot.innerHTML=`<img src="${esc(src)}" alt="" class="player-sticker" referrerpolicy="no-referrer">`;
      });
      content.querySelectorAll(`[data-lazy-player-cell="${CSS.escape(id)}"]`).forEach(slot=>{
        const el=document.createElement('img');
        el.src=src;el.alt='';el.className='player-sticker';el.referrerPolicy='no-referrer';
        if(slot.classList.contains('leader-photo-blank')){
          const wrap=document.createElement('span');
          wrap.className='leader-photo';
          wrap.append(el);
          slot.replaceWith(wrap);
        }else{
          slot.replaceWith(el);
        }
      });
    }
  }
}
async function ensureImagesLoaded(tableName,ids){
  if(!LAZY_IMAGE_TABLES.has(tableName))return;
  const unique=[...new Set((ids||[]).filter(id=>id&&!String(id).startsWith('temp-')&&!imageCache.has(`${tableName}:${id}`)))];
  if(!unique.length)return;
  const waitPromises=[];
  const toResolve=[];
  for(const id of unique){
    const key=`${tableName}:${id}`;
    if(inFlightImagePromises.has(key))waitPromises.push(inFlightImagePromises.get(key));
    else toResolve.push(id);
  }
  if(toResolve.length){
    const batchPromise=(async()=>{
      const cached=await idbGetImages(tableName,toResolve);
      const fromIdbIds=[];
      const missing=[];
      for(const id of toResolve){
        if(cached.has(id)){
          const val=cached.get(id)??null;
          imageCache.set(`${tableName}:${id}`,val);
          const rec=get(tableName,id);
          if(rec)rec.imagem=val;
          fromIdbIds.push(id);
        }else{
          missing.push(id);
        }
      }
      if(fromIdbIds.length)hydrateLazyImages(tableName,fromIdbIds);
      const chunkSize=40;
      for(let i=0;i<missing.length;i+=chunkSize){
        const chunk=missing.slice(i,i+chunkSize);
        try{
          const {data:rows,error}=await db.from(tableName).select('id,imagem').in('id',chunk);
          if(error)continue;
          const byId=new Map((rows||[]).map(r=>[r.id,r.imagem??null]));
          const toStore=[];
          for(const id of chunk){
            const val=byId.has(id)?byId.get(id):null;
            const key=`${tableName}:${id}`;
            imageCache.set(key,val);
            const rec=get(tableName,id);
            if(rec)rec.imagem=val;
            toStore.push([key,val]);
          }
          idbPutImages(toStore);
          hydrateLazyImages(tableName,chunk);
        }catch{}
      }
    })();
    for(const id of toResolve)inFlightImagePromises.set(`${tableName}:${id}`,batchPromise);
    batchPromise.finally(()=>{for(const id of toResolve)inFlightImagePromises.delete(`${tableName}:${id}`)});
    waitPromises.push(batchPromise);
  }
  if(waitPromises.length)await Promise.all(waitPromises);
}
function ensureClubPlayerImages(clubId){
  if(!clubId)return Promise.resolve();
  const ids=(data.jogadores||[]).filter(p=>p.clube_id===clubId&&!p._pending).map(p=>p.id);
  return ensureImagesLoaded('jogadores',ids);
}

async function fetchTableFast(t){
  const cfg=TABLE_FETCH_CONFIG[t]||{select:'*',pageSize:1000};
  let sel=cfg.select;
  let pageSize=cfg.pageSize||1000;
  let firstRows=null, totalCount=null;
  while(true){
    const {data:r,error,count}=await db.from(t).select(sel,{count:'exact'}).order('id').range(0,pageSize-1);
    if(error){
      if((t==='jogo_assistencias'||t==='jogo_gol_eventos')&&isMissingTableError(error)){assistSchemaPending=true;return []}
      if(extendedTables.includes(t)&&isMissingTableError(error)){schemaPending=true;return []}
      if(futureTables.includes(t)&&isMissingTableError(error)){futureSchemaPending=true;return []}
      if(sel!=='*'&&isMissingColumnError(error)){sel='*';continue}
      if(error.code==='57014'&&pageSize>50){pageSize=Math.max(50,Math.floor(pageSize/2));continue}
      throw error;
    }
    firstRows=r||[];
    totalCount=typeof count==='number'?count:null;
    break;
  }
  if(firstRows.length<pageSize||(totalCount!==null&&firstRows.length>=totalCount)){
    return firstRows;
  }
  const actualStep=firstRows.length;
  if(totalCount!==null&&totalCount>firstRows.length){
    const offsets=[];
    for(let off=firstRows.length;off<totalCount;off+=actualStep)offsets.push(off);
    const pages=new Array(offsets.length);
    const concurrency=6;
    let cursor=0;
    const worker=async()=>{
      while(cursor<offsets.length){
        const idx=cursor++;
        const start=offsets[idx];
        const {data:r,error}=await db.from(t).select(sel).order('id').range(start,start+actualStep-1);
        if(error)throw error;
        pages[idx]=r||[];
      }
    };
    await Promise.all(Array.from({length:Math.min(concurrency,offsets.length)},worker));
    const all=firstRows.slice();
    for(const pg of pages)if(pg?.length)all.push(...pg);
    return all;
  }
  const rows=firstRows.slice();
  let start=firstRows.length;
  while(true){
    const {data:r,error}=await db.from(t).select(sel).order('id').range(start,start+actualStep-1);
    if(error)throw error;
    if(!r?.length)break;
    rows.push(...r);
    if(r.length<actualStep)break;
    start+=r.length;
  }
  return rows;
}
function dataFingerprint(){
  return tables.map(t=>{
    const arr=data[t]||[];
    const last=arr.length?arr[arr.length-1]:null;
    return `${t}:${arr.length}:${last?.id||''}:${last?.adiado??''}:${last?.data_estimada??''}:${last?.portoes_fechados??''}:${last?.formato??''}:${last?.formato_temporada??''}:${last?.escalacao_modo??''}`;
  }).join('|');
}
function isUserEditingForm(){
  if(jogosView==='form'||edit!==null||futureStaging!==null||playerQueue?.items?.length||lineupBatchQueue?.items?.length)return true;
  if(document.querySelector('dialog[open]'))return true;
  const active=document.activeElement;
  if(active&&content&&content.contains(active)&&/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)){
    const inForm=active.closest('form');
    if(inForm&&active.value)return true;
  }
  return false;
}
async function load(){
  schemaPending=false;
  futureSchemaPending=false;
  assistSchemaPending=false;
  const result=await Promise.all(tables.map(async t=>[t,await fetchTableFast(t)]));
  const pendingPlayers=(data.jogadores||[]).filter(p=>p._pending);
  const pendingGames=(data.jogos||[]).filter(g=>g._pending);
  const pendingGameIds=new Set(pendingGames.map(g=>g.id));
  const pendingLineups=(data.jogo_jogadores||[]).filter(r=>r._pending||pendingGameIds.has(r.jogo_id));
  const pendingGoals=(data.jogo_gols||[]).filter(r=>r._pending||pendingGameIds.has(r.jogo_id));
  const pendingAssists=(data.jogo_assistencias||[]).filter(r=>r._pending||pendingGameIds.has(r.jogo_id));
  const pendingGoalEvents=(data.jogo_gol_eventos||[]).filter(r=>r._pending||pendingGameIds.has(r.jogo_id));
  data=Object.fromEntries(result);
  for(const t of LAZY_IMAGE_TABLES){
    for(const row of data[t]||[]){
      const key=`${t}:${row.id}`;
      if(row.imagem!==undefined)imageCache.set(key,row.imagem??null);
      else if(imageCache.has(key))row.imagem=imageCache.get(key);
    }
  }
  if(pendingPlayers.length)data.jogadores=[...data.jogadores,...pendingPlayers];
  if(pendingGames.length){
    const byId=new Map(pendingGames.map(g=>[g.id,g]));
    data.jogos=[...data.jogos.map(g=>byId.get(g.id)||g),...pendingGames.filter(g=>!data.jogos.some(x=>x.id===g.id))];
    data.jogo_jogadores=[...data.jogo_jogadores.filter(r=>!pendingGameIds.has(r.jogo_id)),...pendingLineups];
    data.jogo_gols=[...data.jogo_gols.filter(r=>!pendingGameIds.has(r.jogo_id)),...pendingGoals];
    data.jogo_assistencias=[...(data.jogo_assistencias||[]).filter(r=>!pendingGameIds.has(r.jogo_id)),...pendingAssists];
    data.jogo_gol_eventos=[...(data.jogo_gol_eventos||[]).filter(r=>!pendingGameIds.has(r.jogo_id)),...pendingGoalEvents];
  }
  scheduleCachePersist(tables);
  updateConnectionStatus();
  renderPositionConflicts();
  updateOverdueNotificationUI();
}
async function ensureAuthSession(){
  let {data:d,error}=await db.auth.getSession();
  if(error)throw error;
  if(!d.session){
    const result=await db.auth.signInAnonymously();
    if(result.error)throw result.error;
    d=result.data;
  }
  if(!d.session)throw new Error('Não foi possível iniciar a sessão automática.');
  user=d.session.user;
  return user;
}
async function start(){
  $('#app').hidden=false;
  const cached=await idbReadAllTables();
  let bootedFromCache=false;
  if(cached){
    data=cached;
    bootedFromCache=true;
    syncingInBackground=true;
    applyRouteFromUrl();
    updateConnectionStatus();
    render({replaceUrl:true});
    document.querySelectorAll('nav button').forEach(b=>b.disabled=false);
  }else{
    $('#status').textContent='Conectando…';
    content.innerHTML='<div class="panel"><p>Carregando dados…</p></div>';
    document.querySelectorAll('nav button').forEach(b=>b.disabled=true);
  }
  try{
    const beforeFp=bootedFromCache?dataFingerprint():'';
    await Promise.all([ensureAuthSession(),load()]);
    syncingInBackground=false;
    updateConnectionStatus();
    const noticeMsg=schemaNoticeMessage();
    if(noticeMsg)notify(noticeMsg,true);
    if(!bootedFromCache){
      applyRouteFromUrl();
      render({replaceUrl:true});
      document.querySelectorAll('nav button').forEach(b=>b.disabled=false);
    }else if(dataFingerprint()!==beforeFp&&!isUserEditingForm()){
      render({replaceUrl:true});
    }
    maybeShowOverduePopupOnAccess();
  }catch(e){
    syncingInBackground=false;
    $('#status').textContent='Falha na conexão';
    notify(e.message||'Não foi possível conectar ao banco.',true);
    if(!bootedFromCache){
      content.innerHTML='<div class="panel"><h2>Conexão não iniciada</h2><p>Se o acesso anônimo estiver desativado, habilite Anonymous Sign-Ins em Authentication no painel Supabase. Depois tente novamente.</p><div class="actions"><button id="retry-connection">Tentar novamente</button></div></div>';
      $('#retry-connection').onclick=start;
    }
  }
}
start();
const validTabs={
  cadastros:['campeonatos','clubes','estadios','jogadores'],
  jogos:['realizados','futuros','adiados'],
  analise:['clubes','campeonatos','rodadas'],
  desempenho:['geral','mandante','visitante'],
  campeonato:['classificacao','artilharia','assistencias','participacoes'],
  jogadores:['artilharia','assistencias','participacoes','duplas']
};
let syncingPopstate=false;
function currentRoutePath(){
  if(page==='cadastros')return `/cadastros/${reg}`;
  if(page==='jogos')return edit?`/jogos/editar/${edit}`:jogosView==='form'?'/jogos/inserir':jogosTab==='realizados'?'/jogos':`/jogos/${jogosTab}`;
  if(page==='analise')return `/analise/${audience}`;
  if(page==='desempenho')return `/desempenho/${perf}`;
  if(page==='clubes')return clubStatsId?`/clubes/${clubStatsId}`:'/clubes';
  if(page==='campeonato')return campViewId?(campTab==='classificacao'?`/campeonato/${campViewId}`:`/campeonato/${campViewId}/${campTab}`):'/campeonato';
  if(page==='jogadores')return `/jogadores/${jogadoresTab}`;
  if(page==='danger')return '/danger';
  return '/home';
}
function syncUrl(replace=false){
  if(syncingPopstate||location.protocol==='file:')return;
  const target=currentRoutePath();
  if(location.pathname===target&&!location.search&&!location.hash)return;
  try{history[replace?'replaceState':'pushState']({page,reg,audience,perf,jogosTab,jogosView,edit},'',target)}catch{}
}
function applyRouteFromUrl(){
  const rawPath=location.pathname==='/'&&location.hash.startsWith('#/')?location.hash.slice(1):location.pathname;
  const segs=rawPath.replace(/^\/+|\/+$/g,'').split('/').filter(Boolean).map(s=>decodeURIComponent(s).toLowerCase());
  const rawSegs=rawPath.replace(/^\/+|\/+$/g,'').split('/').filter(Boolean).map(s=>decodeURIComponent(s));
  const [p='',sub='']=segs;
  const keepInsertSession=p==='jogos'&&(sub==='inserir'||sub==='novo');
  edit=null;image=null;jogosView='list';pendingFuturePrefill=null;initialLineupPasteMode='single';
  returnToGameFormAfterEdit=false;editingBatchItemIndex=null;
  if(!keepInsertSession){lineupBatchQueue=null;lastInsertedGame=null}
  if(!p||p==='home'||p==='visao-geral'||p==='index.html'){
    page='home';
  }else if(p==='cadastros'){
    page='cadastros';
    reg=validTabs.cadastros.includes(sub)?sub:'campeonatos';
  }else if(p==='jogos'){
    page='jogos';
    if(sub==='inserir'||sub==='novo'){jogosView='form'}
    else if(sub==='editar'&&rawSegs[2]&&get('jogos',rawSegs[2])){jogosView='form';edit=rawSegs[2]}
    else{
      jogosView='list';
      jogosTab=validTabs.jogos.includes(sub)?sub:'realizados';
      if(jogosTab==='realizados')jogosAutoRound=true;
    }
  }else if(p==='clubes'){
    page='clubes';
    clubStatsId=rawSegs[1]&&get('clubes',rawSegs[1])?rawSegs[1]:'';
    clubView={camp:'',season:'current'};
  }else if(p==='campeonato'||p==='campeonatos'){
    page='campeonato';
    campViewId=rawSegs[1]&&get('campeonatos',rawSegs[1])?rawSegs[1]:'';
    campTab=validTabs.campeonato.includes(segs[2])?segs[2]:'classificacao';
    campStandingsState={season:'',round:'',autoRound:true,gamesScope:'round',futuresScope:'round'};
    campLeaderFilter={season:'',club:'',pos:'',query:''};
  }else if(p==='jogadores'){
    page='jogadores';
    jogadoresTab=validTabs.jogadores.includes(sub)?sub:'artilharia';
  }else if(p==='analise'){
    page='analise';
    audience=validTabs.analise.includes(sub)?sub:'clubes';
  }else if(p==='desempenho'){
    page='desempenho';
    perf=validTabs.desempenho.includes(sub)?sub:'geral';
  }else if(p==='danger'){
    page='danger';
  }else{
    page='home';
  }
}
window.addEventListener('popstate',()=>{
  if(!user)return;
  syncingPopstate=true;
  applyRouteFromUrl();
  render();
  syncingPopstate=false;
});
function navigate(p){selectedGameIds.clear();gamePage=1;futurePage=1;postponedPage=1;clubPage=1;playerPage=1;roundCamp='';playerClubFilter='';selectedPlayerIds.clear();lastSelectedPlayerId=null;jogosView='list';jogosTab='realizados';jogosAutoRound=true;pendingFuturePrefill=null;lineupBatchQueue=null;lastInsertedGame=null;returnToGameFormAfterEdit=false;editingBatchItemIndex=null;initialLineupPasteMode='single';clubSort={key:'media',dir:'desc'};campSort={key:'media',dir:'desc'};roundSort={key:'rodada',dir:'asc'};clubPosSort={key:'pos',dir:'asc'};playerSort={key:'nome_popular',dir:'asc'};perfSort={key:'p',dir:'desc'};clubStatsId='';clubList={camp:'',season:'current',country:''};clubCardPage=1;campViewId='';campTab='classificacao';campCardPage=1;campListFilter={country:''};campStandingsState={season:'',round:'',autoRound:true,gamesScope:'round',futuresScope:'round'};campLeaderFilter={season:'',club:'',pos:'',query:''};jogadoresTab='artilharia';jogadoresFilter={periodMode:'season',season:'current',year:'current',camp:'',playCountry:'',club:'',nationality:'',pos:'',query:''};duplasMode='combined';page=p;edit=null;image=null;filter={camp:'',year:'',club:'',round:'',metric:'media',lineup:'with',attendance:'all'};const noticeMsg=schemaNoticeMessage();notify(noticeMsg,Boolean(noticeMsg));render()}document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
function render({replaceUrl=false}={}){activePlayersView=null;syncUrl(replaceUrl);renderPositionConflicts();updateOverdueNotificationUI();document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));$('#heading').textContent=names[page][0];$('#subtitle').textContent=names[page][1];document.title=`${names[page][0]} · Público & Desempenho`;({home, cadastros, jogos, clubes, campeonato, jogadores:jogadoresPage, analise, desempenho, danger}[page])()}
function tabs(items,value,fn){const div=document.createElement('div');div.className='tabs';items.forEach(([id,label])=>{const b=document.createElement('button');b.textContent=label;b.classList.toggle('active',id===value);b.onclick=()=>fn(id);div.append(b)});content.append(div)}
function panel(html){const el=document.createElement('div');el.className='panel';el.innerHTML=html;content.append(el);return el}
function metrics(items){const el=document.createElement('div');el.className='metrics';el.innerHTML=items.map(([label,value,extra])=>{const tip=extra?.title?` title="${esc(extra.title)}"`:'';const sub=extra?.sub?`<small${tip}>${esc(extra.sub)}</small>`:'';return `<div class="metric"${tip}><span>${esc(label)}</span><strong>${esc(value)}</strong>${sub}</div>`}).join('');content.append(el)}
function table(headers,rows){const p=panel(`<div class="scroll"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>${rows.length?'':'<div class="empty">Nenhum registro encontrado.</div>'}</div>`);return p}
function field(label,key,value='',type='text',attrs='',req=true){return `<label>${esc(label)}<input name="${key}" type="${type}" value="${esc(value)}" ${req?'required ':''}${attrs}></label>`}
function comboBox(key,items,value='',optional=false,placeholder=''){return `<div class="combobox" data-key="${key}"><input type="text" autocomplete="off" placeholder="${esc(placeholder||(optional?'Todos · digite para filtrar':'Digite para pesquisar'))}" value="${esc(items.find(x=>x.id===value)?.label||'')}" ${optional?'':'required'}><input type="hidden" name="${key}" value="${esc(value)}"><div class="combo-options" hidden></div></div>`}
function combo(label,key,items,value='',optional=false,placeholder=''){return `<label>${esc(label)}${comboBox(key,items,value,optional,placeholder)}</label>`}
function normalizeText(s){return String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()}
function bindCombo(root,key,items,onChange=()=>{},optional=false,behavior={}){
  const wrap=root.querySelector(`[data-key="${key}"]`),input=wrap.querySelector('input[type=text]'),hidden=wrap.querySelector('input[type=hidden]'),list=wrap.querySelector('.combo-options');
  const available=()=>typeof items==='function'?items():items;
  const isFreeText=()=>Boolean(behavior.allowFreeText?.());
  const isSearchDisabled=()=>Boolean(behavior.disableSearch?.());
  let matches=[],active=-1,navigated=false;
  list.id='combo-list-'+key;list.setAttribute('role','listbox');input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');
  function close(){list.hidden=true;navigated=false;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')}
  function highlight(index,scroll=false){active=index;Array.from(list.querySelectorAll('[role="option"]')).forEach((b,i)=>{b.classList.toggle('combo-active',i===active);b.setAttribute('aria-selected',String(i===active));if(i===active){input.setAttribute('aria-activedescendant',b.id);if(scroll)b.scrollIntoView({block:'nearest'})}});if(active<0)input.removeAttribute('aria-activedescendant')}
  function show(){if(input.readOnly)return;if(isSearchDisabled()){close();return}navigated=false;list.replaceChildren();const q=hidden.value?'':normalizeText(input.value);matches=available().filter(x=>normalizeText(x.search||x.label).includes(q));if(optional&&behavior.includeAll!==false&&!q)matches=[{id:'',label:'',display:behavior.allLabel||'Todos'},...matches];
    matches.forEach((x,i)=>{let b=document.createElement('button');b.type='button';b.tabIndex=-1;b.id=list.id+'-'+i;b.setAttribute('role','option');if(x.optionHtml)b.innerHTML=x.optionHtml;else b.textContent=x.display||x.label;b.onmousedown=e=>e.preventDefault();b.onmouseenter=()=>highlight(i);b.onclick=()=>{if(choose(x))behavior.advance?.({justSelected:true,trigger:'click'})};list.append(b)});
    if(!matches.length){
      if(isFreeText()&&input.value.trim()){
        list.textContent=typeof behavior.freeTextHint==='function'?behavior.freeTextHint(input.value.trim()):`Sem cadastro · será usado "${input.value.trim()}"`;
      }else{
        list.textContent=typeof behavior.emptyText==='function'?behavior.emptyText():(behavior.emptyText||'Nenhum resultado');
      }
    }
    list.hidden=false;input.setAttribute('aria-expanded','true');const selected=matches.findIndex(x=>x.id===hidden.value&&Boolean(hidden.value));highlight(selected>=0?selected:matches.length?0:-1);
  }
  function choose(x,emit=true){if(!x)return false;if(x.id&&!available().some(v=>v.id===x.id))return false;input.value=x.label;hidden.value=x.id;input.setCustomValidity('');close();if(emit)onChange(x.id);return true}
  function clear(emit=true){choose({id:'',label:''},emit)}
  function setFreeText(text){hidden.value='';input.value=String(text??'').trim();input.setCustomValidity('');close()}
  function validateSelection(){if(hidden.value&&!available().some(x=>x.id===hidden.value))clear(false);if(!hidden.value&&input.value.trim()&&isFreeText())input.setCustomValidity('');if(!list.hidden)show()}
  input.onfocus=show;input.onclick=()=>{if(list.hidden)show()};
  input.oninput=()=>{const previous=hidden.value;hidden.value='';input.setCustomValidity(input.value&&!isFreeText()?'Selecione uma opção da lista.':'');if(previous)behavior.onClear?.();behavior.onTextChange?.(input.value);show();if(!input.value&&optional)onChange('')};
  input.onblur=()=>{
    if(isSearchDisabled()){close();return}
    if(isFreeText()){
      if(!list.hidden&&!hidden.value&&input.value.trim()){
        const exact=matches.find(x=>normalizeText(x.label)===normalizeText(input.value));
        if(exact)choose(exact);
      }
      close();
      return;
    }
    if((!optional||behavior.autoSelectOnBlur)&&!list.hidden&&!hidden.value&&input.value.trim()&&active>=0)choose(matches[active]);
    else{if(!optional&&!hidden.value&&behavior.restoreOnEmpty)behavior.restoreOnEmpty();close()}
  };
  input.onkeydown=e=>{if(input.readOnly)return;if(isSearchDisabled()){if(e.key==='Tab'&&!e.shiftKey&&behavior.advance){if(behavior.advance({justSelected:false,trigger:'tab'})!==false)e.preventDefault()}return}if(e.key==='Escape'){close();return}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden)show();else if(matches.length){highlight((active+(e.key==='ArrowDown'?1:-1)+matches.length)%matches.length,true);navigated=true}return}if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey&&!list.hidden){e.preventDefault();if(active>=0&&choose(matches[active]))behavior.advance?.({justSelected:true,trigger:'enter'});else if(isFreeText()&&input.value.trim()){close();behavior.advance?.({justSelected:false,trigger:'enter'})}return}if(e.key==='Tab'){
      // Confirma a opção e executa a navegação no mesmo evento, sem depender do blur.
      let justSelected=false;
      if(!list.hidden&&navigated&&active>=0){
        justSelected=choose(matches[active]);
      }else if(!hidden.value&&input.value.trim()){
        if(list.hidden)show();
        const exact=matches.find(x=>normalizeText(x.label)===normalizeText(input.value));
        if(isFreeText()){
          if(exact)justSelected=choose(exact);
        }else{
          justSelected=choose(exact||matches[active]);
        }
      }
      close();
      if(!e.shiftKey&&(hidden.value||(isFreeText()&&input.value.trim()))&&behavior.advance){if(behavior.advance({justSelected,trigger:'tab'})!==false)e.preventDefault()}
    }};
  return {choose,clear,setFreeText,validateSelection,close,input,hidden};
}
function liveFilterCombo(label,key,value='',placeholder='Todos · digite para filtrar'){
  return `<label>${esc(label)}<div class="combobox" data-live-combo="${esc(key)}"><input type="text" autocomplete="off" placeholder="${esc(placeholder)}" value="${esc(value)}"><div class="combo-options" hidden></div></div></label>`;
}
function bindLiveFilterCombo(root,key,items,{allLabel='Todos',onInput=()=>{}}={}){
  const wrap=root.querySelector(`[data-live-combo="${key}"]`);
  if(!wrap)return null;
  const input=wrap.querySelector('input[type=text]');
  const list=wrap.querySelector('.combo-options');
  const available=()=>typeof items==='function'?items():items;
  let matches=[], active=-1;
  list.id='live-combo-list-'+key;
  list.setAttribute('role','listbox');
  input.setAttribute('role','combobox');
  input.setAttribute('aria-autocomplete','list');
  input.setAttribute('aria-controls',list.id);
  input.setAttribute('aria-expanded','false');
  function close(){
    list.hidden=true;
    active=-1;
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
  }
  function highlight(index,scroll=false){
    active=index;
    Array.from(list.querySelectorAll('[role="option"]')).forEach((b,i)=>{
      b.classList.toggle('combo-active',i===active);
      b.setAttribute('aria-selected',String(i===active));
      if(i===active){
        input.setAttribute('aria-activedescendant',b.id);
        if(scroll)b.scrollIntoView({block:'nearest'});
      }
    });
    if(active<0)input.removeAttribute('aria-activedescendant');
  }
  function pick(opt){
    if(!opt)return;
    input.value=opt.value;
    close();
    onInput(opt.value);
  }
  function show(){
    list.replaceChildren();
    const q=normalizeText(input.value);
    const filtered=available().filter(x=>normalizeText(x.label).includes(q));
    matches=(!q||filtered.length)?[{value:'',label:'',display:allLabel},...filtered]:[];
    matches.forEach((opt,i)=>{
      const b=document.createElement('button');
      b.type='button';
      b.tabIndex=-1;
      b.id=list.id+'-'+i;
      b.setAttribute('role','option');
      b.textContent=opt.display||opt.label;
      b.onmousedown=e=>e.preventDefault();
      b.onmouseenter=()=>highlight(i);
      b.onclick=()=>pick(opt);
      list.append(b);
    });
    if(!matches.length)list.textContent='Nenhum resultado';
    list.hidden=false;
    input.setAttribute('aria-expanded','true');
    const exactIdx=q?matches.findIndex(m=>m.value&&normalizeText(m.value)===q):-1;
    highlight(exactIdx>=0?exactIdx:(q&&matches.length>1?1:-1));
  }
  input.onfocus=show;
  input.onclick=()=>{if(list.hidden)show()};
  input.oninput=()=>{onInput(input.value);show()};
  input.onblur=()=>close();
  input.onkeydown=e=>{
    if(e.key==='Escape'){close();return}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      if(list.hidden)show();
      else if(matches.length)highlight((active+(e.key==='ArrowDown'?1:-1)+matches.length)%matches.length,true);
      return;
    }
    if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey&&!list.hidden&&active>=0){
      e.preventDefault();
      pick(matches[active]);
    }
  };
  return {input,close};
}
function uniqueLabeledOptions(rawList){
  const seen=new Map();
  for(const raw of rawList){
    const label=String(raw||'').trim();
    const key=normalizeText(label);
    if(key&&!seen.has(key))seen.set(key,label);
  }
  return [...seen.values()]
    .sort((a,b)=>a.localeCompare(b,'pt-BR'))
    .map(label=>({value:label,label}));
}
const options=(t,predicate=()=>true)=>data[t].filter(predicate).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')).map(x=>({id:x.id,label:x.nome}));
function playerAvatarMarkup(p){
  if(!p)return '<span class="lineup-avatar is-empty" aria-hidden="true"></span>';
  const pic=img(p);
  if(pic)return `<span class="lineup-avatar has-photo"><img src="${esc(p.imagem)}" alt="" class="player-sticker" referrerpolicy="no-referrer"></span>`;
  const initials=String(p.nome_popular||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?';
  const lazyAttr=!p._pending&&!hasImageLoaded('jogadores',p.id)?` data-lazy-avatar="${esc(p.id)}"`:'';
  return `<span class="lineup-avatar is-initials"${lazyAttr} aria-hidden="true">${esc(initials)}</span>`;
}
function playerShirtMarkup(p,shirtOverride=null,{clickable=false}={}){
  const raw=(shirtOverride!=null&&shirtOverride!=='')?shirtOverride:p?.numero_camisa;
  const hasNum=raw!=null&&raw!=='';
  const text=hasNum?'#'+esc(raw):'—';
  if(clickable&&p){
    const tip=hasNum?`Camisa ${raw} — clique para alterar o número da camisa`:'Sem número da camisa — clique para informar';
    return `<button type="button" class="lineup-shirt lineup-shirt-btn${hasNum?'':' is-empty'}" data-edit-slot-shirt title="${esc(tip)}" aria-label="${esc(tip)}">${text}</button>`;
  }
  return `<span class="lineup-shirt${hasNum?'':' is-empty'}" title="${hasNum?`Camisa ${esc(raw)}`:'Sem número da camisa'}">${text}</span>`;
}
function playerOptionItem(p,{showShirt=true}={}){
  const shirtPart=showShirt?playerShirtMarkup(p):'';
  const search=[p.nome_popular,p.nome_completo,showShirt&&p.numero_camisa!=null?String(p.numero_camisa):''].filter(Boolean).join(' ');
  return {
    id:p.id,
    label:p.nome_popular,
    search,
    optionHtml:`<span class="combo-player-opt">${playerAvatarMarkup(p)}${shirtPart}<span class="combo-player-name">${esc(p.nome_popular)}</span></span>`
  };
}
function updateRowPlayerMeta(row,playerId,shirtOverride=null,{clickableShirt=false}={}){
  if(!row)return;
  const p=playerId?get('jogadores',playerId):null;
  const avatarSlot=row.querySelector('[data-player-avatar]');
  if(avatarSlot)avatarSlot.innerHTML=playerAvatarMarkup(p);
  const shirtSlot=row.querySelector('[data-player-shirt]');
  if(shirtSlot)shirtSlot.innerHTML=playerShirtMarkup(p,shirtOverride,{clickable:clickableShirt});
}
async function updatePlayerShirtNumber(playerId,newShirtRaw){
  const pl=get('jogadores',playerId);
  if(!pl)return {ok:false,error:'Jogador não encontrado.'};
  if(pl.posicao==='Técnico')return {ok:false,error:'Técnicos não possuem número de camisa.'};
  const newShirt=Number(String(newShirtRaw??'').trim());
  if(!Number.isInteger(newShirt)||newShirt<1||newShirt>999){
    return {ok:false,error:'Informe um número de camisa válido (entre 1 e 999).'};
  }
  if(pl.clube_id){
    const dupKey=findDuplicateLineupKeyInClub({
      nome_popular:pl.nome_popular,
      numero_camisa:newShirt,
      posicao:pl.posicao,
      clube_id:pl.clube_id
    },pl.id);
    if(dupKey){
      return {ok:false,error:`Já existe "${dupKey.nome_popular}" (#${newShirt}) cadastrado em ${name('clubes',pl.clube_id)}.`};
    }
  }
  const {data:row,error}=await db.from('jogadores').update({numero_camisa:newShirt}).eq('id',pl.id).select('*').single();
  if(error)return {ok:false,error:error.message||'Não foi possível atualizar o número da camisa.'};
  if(row?.id){
    if(row.imagem!==undefined)cacheImageLocally('jogadores',row.id,row.imagem);
    data.jogadores=data.jogadores.map(p=>p.id===row.id?row:p);
    scheduleCachePersist(['jogadores']);
  }
  return {ok:true,row:row||{...pl,numero_camisa:newShirt},newShirt};
}
function playerOptions(clubId,excludeIds=new Set()){
  if(!clubId)return [];
  return data.jogadores
    .filter(p=>p.clube_id===clubId&&p.posicao!=='Técnico'&&!excludeIds.has(p.id))
    .sort((a,b)=>a.nome_popular.localeCompare(b.nome_popular,'pt-BR'))
    .map(p=>playerOptionItem(p,{showShirt:true}));
}
function coachOptions(clubId){
  if(!clubId)return [];
  return data.jogadores
    .filter(p=>p.clube_id===clubId&&p.posicao==='Técnico')
    .sort((a,b)=>a.nome_popular.localeCompare(b.nome_popular,'pt-BR'))
    .map(p=>playerOptionItem(p,{showShirt:false}));
}
function defaultCoachForClub(clubId){
  if(!clubId)return '';
  const coaches=data.jogadores.filter(p=>p.clube_id===clubId&&p.posicao==='Técnico');
  if(coaches.length===1)return coaches[0].id;
  if(coaches.length>1){
    const prev=data.jogos
      .filter(j=>(j.casa_id===clubId&&j.tecnico_casa_id)||(j.fora_id===clubId&&j.tecnico_fora_id))
      .sort((a,b)=>b.data.localeCompare(a.data)||a.id.localeCompare(b.id))[0];
    const prevId=prev?(prev.casa_id===clubId?prev.tecnico_casa_id:prev.tecnico_fora_id):'';
    if(prevId&&coaches.some(c=>c.id===prevId))return prevId;
  }
  return '';
}
function extractSlugNameFromUrl(url){
  const m=String(url??'').match(/transfermarkt\.[^/]+\/([^/]+)\/profil\//i);
  if(!m)return '';
  try{return decodeURIComponent(m[1]).replace(/[-_]+/g,' ').trim()}
  catch{return m[1].replace(/[-_]+/g,' ').trim()}
}
function parseLineupSideToken(raw){
  const n=normalizeText(raw);
  if(n==='casa'||n==='mandante'||n==='home')return 'casa';
  if(n==='fora'||n==='visitante'||n==='away')return 'fora';
  return '';
}
function parseLineupRoleToken(raw){
  const n=normalizeText(raw);
  if(n.startsWith('titular'))return 'titular';
  if(n.startsWith('reserva')||n.startsWith('suplente')||n.startsWith('banco'))return 'reserva';
  if(n.includes('tecnico')||n.includes('treinador')||n==='coach')return 'tecnico';
  return '';
}
function parseLineupEventRoleToken(raw){
  const n=normalizeText(raw);
  if(!n)return '';
  if(n==='gol contra'||n.startsWith('gol contra ')||n==='autogol'||n==='auto gol'||n==='own goal')return 'gol_contra';
  if(n==='gol'||n.startsWith('gol ')||n.startsWith('gol(')||n.startsWith('gol-')||n==='goal'||n.startsWith('goal '))return 'gol';
  if(n==='assistencia'||n.startsWith('assistencia ')||n==='assist'||n.startsWith('assist '))return 'assistencia';
  return '';
}
function parseEventScoreToken(raw){
  const m=String(raw??'').trim().match(/^(\d+)\s*[:xX-]\s*(\d+)$/);
  if(!m)return null;
  const casa=Number(m[1]), fora=Number(m[2]);
  if(!Number.isInteger(casa)||!Number.isInteger(fora)||casa<0||fora<0)return null;
  return {casa,fora,key:`${casa}:${fora}`};
}
function isLineupHeaderLine(parts){
  const p0=normalizeText(parts[0]||'');
  const p1=normalizeText(parts[1]||'');
  const p3=normalizeText(parts[3]||'');
  return (p0==='clube'||p0==='time'||p0==='equipe')&&(p1==='lado'||p1==='mando'||p3==='funcao'||p3==='papel'||p3==='tipo');
}
function parseLineupPaste(raw){
  const lines=splitPlayerPasteLines(raw);
  const sides={
    casa:{clubName:'',clubNames:[],formation:'',starters:[],subs:[],coach:null,goals:[],ownGoals:0},
    fora:{clubName:'',clubNames:[],formation:'',starters:[],subs:[],coach:null,goals:[],ownGoals:0}
  };
  const ignoredLines=[];
  const overflowLines=[];
  const rawEvents=[];
  let parsedCount=0;
  for(const line of lines){
    const hasTabs=line.includes('\t');
    let parts=hasTabs
      ? line.split('\t').map(s=>s.trim())
      : line.trim().split(/\s{2,}/).map(s=>s.trim());
    if(isLineupHeaderLine(parts))continue;
    const side=parseLineupSideToken(parts[1]);
    if(!side){ignoredLines.push(line);continue}
    const tipo=parts.length>=5?parseLineupRoleToken(parts[3]):'';
    if(tipo){
      const clubName=parts[0]||'';
      const formation=parts[2]||'';
      let camisa='', nome='', subRaw='', url='';
      if(hasTabs){
        camisa=parsePasteShirtNumber(parts[4]);
        nome=(parts[5]||'').trim();
        subRaw=parts[6]||'';
        url=parts.slice(7).find(p=>/^https?:\/\/\S+$/i.test(p))||'';
        if(!url&&/^https?:\/\/\S+$/i.test(subRaw)){url=subRaw;subRaw=''}
      }else{
        const urlIdx=parts.findIndex((p,i)=>i>=4&&/^https?:\/\/\S+$/i.test(p));
        url=urlIdx>=0?parts[urlIdx]:'';
        const mid=parts.slice(4,urlIdx>=0?urlIdx:parts.length).filter(Boolean);
        if(mid.length&&parsePasteShirtNumber(mid[0]))camisa=parsePasteShirtNumber(mid.shift());
        if(mid.length&&/^(sim|nao|não|s|n|yes|no)$/i.test(normalizeText(mid[mid.length-1])))subRaw=mid.pop();
        nome=mid.join(' ').trim();
      }
      if(!nome&&!camisa){ignoredLines.push(line);continue}
      const substituido=/^(sim|s|yes|true|1|x)$/i.test(normalizeText(subRaw));
      const urlSlugName=extractSlugNameFromUrl(url);
      const entry={side,clubName,formation,tipo,camisa,nome,substituido,url,urlSlugName};
      const bucket=sides[side];
      if(clubName){
        if(!bucket.clubName)bucket.clubName=clubName;
        const clubKey=normalizePlayerKey(clubName);
        if(clubKey&&!bucket.clubNames.some(c=>normalizePlayerKey(c)===clubKey))bucket.clubNames.push(clubName);
      }
      if(formation&&!bucket.formation)bucket.formation=formation;
      if(tipo==='titular'){
        if(bucket.starters.length<11){bucket.starters.push(entry);parsedCount++}
        else overflowLines.push(line);
      }else if(tipo==='reserva'){
        if(bucket.subs.length<MAX_SUBS){bucket.subs.push(entry);parsedCount++}
        else overflowLines.push(line);
      }else if(tipo==='tecnico'){
        if(!bucket.coach){bucket.coach=entry;parsedCount++}
        else overflowLines.push(line);
      }
      continue;
    }
    // Formato 2: linhas de evento (Gol, Gol de falta, Gol de pênalti, Gol contra, Assistência)
    let eventRoleIdx=-1, eventType='';
    if(hasTabs){
      if(parseLineupEventRoleToken(parts[3])){eventRoleIdx=3;eventType=parseLineupEventRoleToken(parts[3])}
      else if(parseLineupEventRoleToken(parts[2])){eventRoleIdx=2;eventType=parseLineupEventRoleToken(parts[2])}
    }else{
      for(const idx of [2,3]){
        const et=parseLineupEventRoleToken(parts[idx]);
        if(et){eventRoleIdx=idx;eventType=et;break}
      }
    }
    if(!eventType){ignoredLines.push(line);continue}
    const clubName=parts[0]||'';
    let nome='', url='', scoreTok=null;
    if(hasTabs){
      const afterRole=parts.slice(eventRoleIdx+1);
      url=afterRole.find(p=>/^https?:\/\/\S+$/i.test(p))||'';
      scoreTok=afterRole.map(parseEventScoreToken).find(Boolean)||null;
      const directName=eventRoleIdx===3?(parts[5]||''):(parts[4]||'');
      nome=directName.trim()||afterRole.find(p=>p&&!/^https?:\/\/\S+$/i.test(p)&&!parseEventScoreToken(p))||'';
    }else{
      const rest=parts.slice(eventRoleIdx+1).filter(Boolean);
      const nameParts=[];
      for(const tok of rest){
        if(!url&&/^https?:\/\/\S+$/i.test(tok)){url=tok;continue}
        const sc=parseEventScoreToken(tok);
        if(!scoreTok&&sc){scoreTok=sc;continue}
        nameParts.push(tok);
      }
      nome=nameParts.join(' ').trim();
    }
    if(!nome&&!url&&eventType!=='gol_contra'){ignoredLines.push(line);continue}
    rawEvents.push({
      side,
      clubName,
      eventType,
      nome,
      url,
      urlSlugName:extractSlugNameFromUrl(url),
      score:scoreTok
    });
  }

  const findEventSlotRef=(bucket,ref)=>{
    if(!bucket||!ref)return null;
    const slots=[
      ...bucket.starters.map((entry,slotIndex)=>({tipo:'titular',slotIndex,entry})),
      ...bucket.subs.map((entry,slotIndex)=>({tipo:'reserva',slotIndex,entry}))
    ];
    const tmKey=transfermarktLinkKey(ref.url);
    if(tmKey){
      const byTm=slots.filter(s=>transfermarktLinkKey(s.entry.url)===tmKey);
      if(byTm.length===1)return {tipo:byTm[0].tipo,slotIndex:byTm[0].slotIndex};
    }
    const slugKey=normalizePlayerKey(ref.urlSlugName);
    if(slugKey){
      const bySlug=slots.filter(s=>normalizePlayerKey(s.entry.urlSlugName)===slugKey);
      if(bySlug.length===1)return {tipo:bySlug[0].tipo,slotIndex:bySlug[0].slotIndex};
    }
    const nameKey=normalizeExactPopularName(ref.nome);
    if(nameKey){
      const byExact=slots.filter(s=>normalizeExactPopularName(s.entry.nome)===nameKey);
      if(byExact.length===1)return {tipo:byExact[0].tipo,slotIndex:byExact[0].slotIndex};
      const byNorm=slots.filter(s=>{
        const ek=normalizePlayerKey(s.entry.nome);
        return ek&&(ek===nameKey||hasTokenSequence(nameKey,ek)||hasTokenSequence(ek,nameKey));
      });
      if(byNorm.length===1)return {tipo:byNorm[0].tipo,slotIndex:byNorm[0].slotIndex};
    }
    return null;
  };

  let maxEventScore=null;
  const lastGoalBySide={casa:null,fora:null};
  const pendingAssists=[];
  for(const ev of rawEvents){
    if(ev.score){
      if(!maxEventScore||(ev.score.casa+ev.score.fora)>(maxEventScore.casa+maxEventScore.fora)){
        maxEventScore={casa:ev.score.casa,fora:ev.score.fora};
      }
    }
    const bucket=sides[ev.side];
    if(ev.eventType==='gol_contra'){
      bucket.ownGoals++;
    }else if(ev.eventType==='gol'){
      const ref={nome:ev.nome,url:ev.url,urlSlugName:ev.urlSlugName,slotRef:findEventSlotRef(bucket,ev)};
      const goalObj={autor:ref,assistente:null,scoreKey:ev.score?.key||''};
      bucket.goals.push(goalObj);
      lastGoalBySide[ev.side]=goalObj;
    }else if(ev.eventType==='assistencia'){
      pendingAssists.push({ev,fallbackGoal:lastGoalBySide[ev.side]||null});
    }
  }
  for(const {ev,fallbackGoal} of pendingAssists){
    const bucket=sides[ev.side];
    let target=null;
    if(ev.score?.key){
      target=bucket.goals.find(g=>g.scoreKey===ev.score.key&&!g.assistente)||null;
    }
    if(!target&&fallbackGoal&&!fallbackGoal.assistente)target=fallbackGoal;
    if(target){
      target.assistente={nome:ev.nome,url:ev.url,urlSlugName:ev.urlSlugName,slotRef:findEventSlotRef(bucket,ev)};
    }
  }

  const casaEventGoals=sides.casa.goals.length+sides.casa.ownGoals;
  const foraEventGoals=sides.fora.goals.length+sides.fora.ownGoals;
  const hasGoalEvents=(casaEventGoals+foraEventGoals)>0;
  const score=hasGoalEvents
    ? {
        casa:Math.max(casaEventGoals,maxEventScore?.casa??0),
        fora:Math.max(foraEventGoals,maxEventScore?.fora??0)
      }
    : null;
  const eventCount=rawEvents.length;
  return {sides,parsedCount,ignoredLines,overflowLines,hasGoalEvents,score,eventCount,maxEventScore};
}
const REGION_COUNTRIES={
  'america do sul':new Set(['argentina','bolivia','brasil','brazil','chile','colombia','equador','ecuador','guiana','paraguai','paraguay','peru','suriname','uruguai','uruguay','venezuela']),
  'south america':new Set(['argentina','bolivia','brasil','brazil','chile','colombia','equador','ecuador','guiana','paraguai','paraguay','peru','suriname','uruguai','uruguay','venezuela']),
  'conmebol':new Set(['argentina','bolivia','brasil','brazil','chile','colombia','equador','ecuador','guiana','paraguai','paraguay','peru','suriname','uruguai','uruguay','venezuela']),
  'europa':new Set(['albania','alemanha','germany','andorra','armenia','austria','azerbaijao','belgica','belgium','bielorrussia','bosnia','bosnia e herzegovina','bulgaria','cazaquistao','chipre','croacia','croatia','dinamarca','denmark','escocia','scotland','eslovaquia','eslovenia','espanha','spain','estonia','finlandia','franca','france','gales','wales','georgia','gibraltar','grecia','greece','holanda','paises baixos','netherlands','hungria','inglaterra','england','irlanda','irlanda do norte','islandia','israel','italia','italy','kosovo','letonia','liechtenstein','lituania','luxemburgo','macedonia do norte','malta','moldavia','montenegro','noruega','norway','polonia','poland','portugal','republica tcheca','tchequia','romenia','russia','san marino','servia','serbia','suecia','sweden','suica','switzerland','turquia','turkey','ucrania','ukraine']),
  'europe':new Set(['albania','alemanha','germany','andorra','armenia','austria','azerbaijao','belgica','belgium','bielorrussia','bosnia','bosnia e herzegovina','bulgaria','cazaquistao','chipre','croacia','croatia','dinamarca','denmark','escocia','scotland','eslovaquia','eslovenia','espanha','spain','estonia','finlandia','franca','france','gales','wales','georgia','gibraltar','grecia','greece','holanda','paises baixos','netherlands','hungria','inglaterra','england','irlanda','irlanda do norte','islandia','israel','italia','italy','kosovo','letonia','liechtenstein','lituania','luxemburgo','macedonia do norte','malta','moldavia','montenegro','noruega','norway','polonia','poland','portugal','republica tcheca','tchequia','romenia','russia','san marino','servia','serbia','suecia','sweden','suica','switzerland','turquia','turkey','ucrania','ukraine']),
  'uefa':new Set(['albania','alemanha','germany','andorra','armenia','austria','azerbaijao','belgica','belgium','bielorrussia','bosnia','bosnia e herzegovina','bulgaria','cazaquistao','chipre','croacia','croatia','dinamarca','denmark','escocia','scotland','eslovaquia','eslovenia','espanha','spain','estonia','finlandia','franca','france','gales','wales','georgia','gibraltar','grecia','greece','holanda','paises baixos','netherlands','hungria','inglaterra','england','irlanda','irlanda do norte','islandia','israel','italia','italy','kosovo','letonia','liechtenstein','lituania','luxemburgo','macedonia do norte','malta','moldavia','montenegro','noruega','norway','polonia','poland','portugal','republica tcheca','tchequia','romenia','russia','san marino','servia','serbia','suecia','sweden','suica','switzerland','turquia','turkey','ucrania','ukraine']),
  'america do norte':new Set(['canada','costa rica','cuba','el salvador','estados unidos','eua','usa','guatemala','haiti','honduras','jamaica','mexico','nicaragua','panama','republica dominicana','trinidad e tobago']),
  'concacaf':new Set(['canada','costa rica','cuba','el salvador','estados unidos','eua','usa','guatemala','haiti','honduras','jamaica','mexico','nicaragua','panama','republica dominicana','trinidad e tobago']),
  'africa':new Set(['africa do sul','algeria','argelia','angola','camaroes','costa do marfim','egito','gana','marrocos','nigeria','rd congo','senegal','tunisia']),
  'caf':new Set(['africa do sul','algeria','argelia','angola','camaroes','costa do marfim','egito','gana','marrocos','nigeria','rd congo','senegal','tunisia']),
  'asia':new Set(['arabia saudita','australia','catar','qatar','china','coreia do sul','emirados arabes','ira','iraque','japao','uzbequistao']),
  'afc':new Set(['arabia saudita','australia','catar','qatar','china','coreia do sul','emirados arabes','ira','iraque','japao','uzbequistao'])
};
const WORLD_REGIONS=new Set(['mundo','mundial','internacional','world','fifa','global']);
const COUNTRY_HINT_MAP={
  argentina:'argentina',arg:'argentina',
  bolivia:'bolivia',bol:'bolivia',
  brasil:'brasil',brazil:'brasil',bra:'brasil',
  chile:'chile',chi:'chile',
  colombia:'colombia',col:'colombia',
  equador:'equador',ecuador:'equador',ecu:'equador',
  paraguai:'paraguai',paraguay:'paraguai',par:'paraguai',
  peru:'peru',per:'peru',
  uruguai:'uruguai',uruguay:'uruguai',uru:'uruguai',montevideo:'uruguai',
  venezuela:'venezuela',ven:'venezuela',
  inglaterra:'inglaterra',england:'inglaterra',ing:'inglaterra',eng:'inglaterra',
  espanha:'espanha',spain:'espanha',esp:'espanha',
  portugal:'portugal',por:'portugal',
  italia:'italia',italy:'italia',ita:'italia',
  franca:'franca',france:'franca',fra:'franca',
  alemanha:'alemanha',germany:'alemanha',ale:'alemanha',ger:'alemanha'
};
function clubMatchesCampCountry(club,camp){
  if(!club||!camp)return true;
  const campCountry=normalizeText(camp.pais);
  if(!campCountry||WORLD_REGIONS.has(campCountry))return true;
  const clubCountry=normalizeText(club.pais);
  if(!clubCountry)return false;
  if(clubCountry===campCountry)return true;
  const regionSet=REGION_COUNTRIES[campCountry];
  if(regionSet)return regionSet.has(clubCountry);
  return false;
}
function extractClubCountryHint(rawName){
  const tokens=normalizePlayerKey(rawName).split(' ').filter(Boolean);
  for(const t of tokens){
    if(COUNTRY_HINT_MAP[t])return COUNTRY_HINT_MAP[t];
  }
  return '';
}
const CLUB_NOISE_TOKENS=new Set(['fc','cf','cd','ud','rcd','ca','sd','rc','sc','ac','as','ss','us','sv','tsg','vfl','vfb','rb','de','da','do','del','la','el','los','las','a','o','club','clube','futebol','futbol','football','balompie']);
const CLUB_GENERIC_TOKENS=new Set(['atletico','athletic','deportivo','deportes','sportivo','sporting','esporte','sport','sociedad','asociacion','associacao','club','clube']);
const CLUB_ACRONYM_STOP=new Set(['de','da','do','dos','das','del','la','el','los','las','y','e','of','the']);
function stripClubCountryCodeSuffix(nameStr){
  return String(nameStr??'').replace(/\/([A-Za-z]{2,4})\s*$/,(m,code)=>COUNTRY_HINT_MAP[normalizeText(code)]?'':m);
}
function clubCoreTokens(nameStr){
  const all=normalizePlayerKey(stripClubCountryCodeSuffix(nameStr)).split(' ').filter(Boolean);
  const core=all.filter(t=>!CLUB_NOISE_TOKENS.has(t));
  return core.length?core:all;
}
function clubAcronym(nameStr){
  const toks=normalizePlayerKey(stripClubCountryCodeSuffix(nameStr)).split(' ').filter(t=>t&&!CLUB_ACRONYM_STOP.has(t));
  if(toks.length<2||toks.length>6)return '';
  return toks.map(t=>t[0]).join('');
}
function matchClubByPastedName(clubName,clubList,opts={}){
  const key=normalizePlayerKey(clubName);
  if(!key||!clubList.length)return null;
  const camp=opts?.camp?resolveCampObj(opts.camp):null;
  const countryFiltered=camp?clubList.filter(c=>clubMatchesCampCountry(get('clubes',c.id)||c,camp)):clubList;
  const campCountryNorm=camp?normalizeText(camp.pais):'';
  const isStrictCampRegion=Boolean(camp&&campCountryNorm&&!WORLD_REGIONS.has(campCountryNorm));
  const pool=countryFiltered.length?countryFiltered:(isStrictCampRegion?[]:clubList);
  if(!pool.length)return null;
  const hintCountry=extractClubCountryHint(clubName);
  const disambiguate=cands=>{
    if(!cands.length)return null;
    if(hintCountry){
      const byCountry=cands.filter(c=>normalizeText((get('clubes',c.id)||c)?.pais||'')===hintCountry);
      if(byCountry.length===1)return byCountry[0];
      if(byCountry.length>1)return null;
    }
    return cands.length===1?cands[0]:null;
  };
  const exact=pool.filter(c=>normalizePlayerKey(c.label)===key);
  if(exact.length)return disambiguate(exact);
  const targetCore=clubCoreTokens(clubName);
  const targetCoreStr=targetCore.join(' ');
  if(targetCoreStr){
    const coreExact=pool.filter(c=>clubCoreTokens(c.label).join(' ')===targetCoreStr);
    if(coreExact.length)return disambiguate(coreExact);
  }
  const fullTarget=key.split(' ').filter(Boolean);
  const scored=[];
  for(const c of pool){
    const ck=normalizePlayerKey(stripClubCountryCodeSuffix(c.label));
    const candCore=clubCoreTokens(c.label);
    const candFull=ck.split(' ').filter(Boolean);
    const seqMatch=ck.length>=3&&(hasTokenSequence(key,ck)||hasTokenSequence(ck,key));
    const aInB=candCore.length>0&&candCore.every(t=>fullTarget.includes(t))&&candCore.some(t=>t.length>=4);
    const bInA=targetCore.length>0&&targetCore.every(t=>candFull.includes(t))&&targetCore.some(t=>t.length>=4);
    if(seqMatch||aInB||bInA){
      const overlap=candCore.filter(t=>targetCore.includes(t)).length;
      const distinctiveOverlap=candCore.filter(t=>targetCore.includes(t)&&!CLUB_GENERIC_TOKENS.has(t)).length;
      const extraDiff=Math.abs(candCore.length-targetCore.length);
      const candPais=normalizeText((get('clubes',c.id)||c)?.pais||'');
      const hintMatch=hintCountry&&candPais===hintCountry?1:0;
      scored.push({c,hintMatch,distinctiveOverlap,overlap,exactAllCand:aInB?1:0,seq:seqMatch?1:0,extraDiff});
    }
  }
  if(scored.length){
    scored.sort((a,b)=>b.hintMatch-a.hintMatch||b.distinctiveOverlap-a.distinctiveOverlap||b.overlap-a.overlap||b.exactAllCand-a.exactAllCand||a.extraDiff-b.extraDiff||b.seq-a.seq);
    const best=scored[0];
    const tied=scored.filter(x=>x.hintMatch===best.hintMatch&&x.distinctiveOverlap===best.distinctiveOverlap&&x.overlap===best.overlap&&x.exactAllCand===best.exactAllCand&&x.extraDiff===best.extraDiff).map(x=>x.c);
    return disambiguate(tied);
  }
  const loose=pool.filter(c=>{
    const ck=normalizePlayerKey(stripClubCountryCodeSuffix(c.label));
    return ck.length>=4&&(key.includes(ck)||ck.includes(key));
  });
  const looseMatch=disambiguate(loose);
  if(looseMatch)return looseMatch;
  const targetAcr=clubAcronym(clubName);
  if(targetAcr.length>=3){
    const acrMatches=pool.filter(c=>normalizePlayerKey(stripClubCountryCodeSuffix(c.label))===targetAcr);
    const hit=disambiguate(acrMatches);
    if(hit)return hit;
  }
  if(key.length>=3&&key.length<=5&&/^[a-z]+$/.test(key)){
    const revAcrMatches=pool.filter(c=>clubAcronym(c.label)===key);
    const hit=disambiguate(revAcrMatches);
    if(hit)return hit;
  }
  return null;
}
const STADIUM_NOISE_TOKENS=new Set(['estadio','arena','municipal','estadual','nacional','olimpico','olympico','stadium','stadion','stade','stadio','campo','parque','complexo','esportivo','desportivo','jornalista','governador','presidente','prefeito','de','da','do','dos','das','del','la','el','the','of','fc','sc']);
function stadiumCoreTokens(nameStr){
  const all=normalizePlayerKey(nameStr).split(' ').filter(Boolean);
  const core=all.filter(t=>!STADIUM_NOISE_TOKENS.has(t));
  return core.length?core:all;
}
function stadiumAliasesStorageKey(){return 'pd-stadium-aliases:'+(user?.id||'anon')}
function readStadiumAliases(){
  try{
    const raw=JSON.parse(localStorage.getItem(stadiumAliasesStorageKey())||'{}');
    return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
  }catch{return {}}
}
function saveStadiumAlias(rawName,stadiumId){
  const key=normalizePlayerKey(rawName);
  if(!key||!stadiumId)return;
  const aliases=readStadiumAliases();
  if(aliases[key]===stadiumId)return;
  aliases[key]=stadiumId;
  try{localStorage.setItem(stadiumAliasesStorageKey(),JSON.stringify(aliases))}catch{}
}
function matchStadiumByPastedName(stadiumName,stadiumList,extraAliases=null){
  const key=normalizePlayerKey(stadiumName);
  if(!key||!stadiumList.length)return null;
  const savedId=extraAliases?.[key]||readStadiumAliases()[key];
  if(savedId){
    const byAlias=stadiumList.find(s=>s.id===savedId);
    if(byAlias)return byAlias;
  }
  const exact=stadiumList.filter(s=>normalizePlayerKey(s.label)===key);
  if(exact.length===1)return exact[0];
  const contains=stadiumList.filter(s=>{
    const sk=normalizePlayerKey(s.label);
    return sk.length>=4&&(hasTokenSequence(key,sk)||hasTokenSequence(sk,key));
  });
  if(contains.length===1)return contains[0];
  const loose=stadiumList.filter(s=>{
    const sk=normalizePlayerKey(s.label);
    return sk.length>=4&&(key.includes(sk)||sk.includes(key));
  });
  if(loose.length===1)return loose[0];
  const targetTokens=stadiumCoreTokens(stadiumName);
  const fullTarget=key.split(' ').filter(Boolean);
  if(targetTokens.length){
    const coreMatches=stadiumList.filter(s=>{
      const candCore=stadiumCoreTokens(s.label);
      const candFull=normalizePlayerKey(s.label).split(' ').filter(Boolean);
      const aInB=candCore.length>0&&candCore.every(t=>fullTarget.includes(t))&&candCore.some(t=>t.length>=4);
      const bInA=targetTokens.every(t=>candFull.includes(t))&&targetTokens.some(t=>t.length>=4);
      return aInB||bInA;
    });
    if(coreMatches.length===1)return coreMatches[0];
  }
  return null;
}
function parsePasteAttendance(raw){
  const s=String(raw??'').trim();
  if(!s||isEmptyPasteToken(s))return null;
  if(!/^\d+(?:[.,\s]\d{3})*$/.test(s))return null;
  const n=Number(s.replace(/[.,\s]/g,''));
  return Number.isInteger(n)&&n>=0&&n<=2147483647?n:null;
}
function isInvalidPastedClubPlaceholder(raw){
  const n=normalizeText(raw);
  return !n||n==='topico do jogo'||n==='match thread'||n==='jogo'||n==='partida';
}
function parseLineupMatchHeaderLine(line){
  const rawParts=line.includes('\t')
    ? line.split('\t').map(s=>s.trim())
    : /\s{2,}/.test(line)
      ? line.trim().split(/\s{2,}/).map(s=>s.trim())
      : line.includes(';')
        ? line.split(';').map(s=>s.trim())
        : line.includes('|')
          ? line.split('|').map(s=>s.trim())
          : [line.trim()];
  const trimmed=rawParts.slice();
  while(trimmed.length&&!trimmed[trimmed.length-1])trimmed.pop();
  if(trimmed.length<3||trimmed.length>8)return null;
  const h0=normalizeText(trimmed[0]), h1=normalizeText(trimmed[1]), h2=normalizeText(trimmed[2]);
  if(/^(data|date)$/.test(h0)&&/^(casa|mandante|home|time casa|clube casa)$/.test(h1)&&/^(fora|visitante|away|time fora|clube fora)$/.test(h2)){
    return {isColumnHeader:true};
  }
  if(rawParts.length>=4&&parseLineupSideToken(rawParts[1])&&(parseLineupRoleToken(rawParts[3])||parseLineupEventRoleToken(rawParts[3])||parseLineupEventRoleToken(rawParts[2])))return null;
  const isoDate=parsePasteDate(trimmed[0]);
  if(!isoDate||!trimmed[1]||!trimmed[2])return null;
  let estadioRaw='', publico=null, rodadaRaw='';
  if(trimmed.length===4){
    const att=parsePasteAttendance(trimmed[3]);
    if(att!==null)publico=att;
    else if(!isEmptyPasteToken(trimmed[3]))estadioRaw=trimmed[3];
  }else if(trimmed.length===5){
    estadioRaw=isEmptyPasteToken(trimmed[3])?'':trimmed[3];
    publico=parsePasteAttendance(trimmed[4]);
    if(publico===null&&!isEmptyPasteToken(trimmed[4])&&!/^portoes?\s*fechados?$/i.test(normalizeText(trimmed[4]))){
      rodadaRaw=trimmed[4];
    }
  }else if(trimmed.length>=6){
    estadioRaw=isEmptyPasteToken(trimmed[3])?'':trimmed[3];
    publico=parsePasteAttendance(trimmed[4]);
    rodadaRaw=isEmptyPasteToken(trimmed[5])?'':trimmed[5];
  }
  return {data:isoDate,casaRaw:trimmed[1],foraRaw:trimmed[2],estadioRaw,publico,rodadaRaw};
}
function parseMultiGameLineupPaste(raw){
  const lines=splitPlayerPasteLines(raw);
  const blocks=[];
  let current=null;
  const orphanLines=[];
  for(const line of lines){
    const header=parseLineupMatchHeaderLine(line);
    if(header?.isColumnHeader)continue;
    if(header){
      if(current)blocks.push(current);
      current={data:header.data,casaRaw:header.casaRaw,foraRaw:header.foraRaw,estadioRaw:header.estadioRaw||'',publico:header.publico??null,rodadaRaw:header.rodadaRaw||'',lines:[]};
      continue;
    }
    if(current)current.lines.push(line);
    else orphanLines.push(line);
  }
  if(current)blocks.push(current);

  if(!blocks.length){
    const parsed=parseLineupPaste(raw);
    return {
      hasMatchHeaders:false,
      games:parsed.parsedCount?[{
        data:'',
        casaRaw:parsed.sides.casa.clubName||'',
        foraRaw:parsed.sides.fora.clubName||'',
        estadioRaw:'',
        publico:null,
        rodadaRaw:'',
        parsed
      }]:[],
      emptyHeaders:0,
      orphanLines:[]
    };
  }

  const games=[];
  let emptyHeaders=0;
  for(const b of blocks){
    const parsed=parseLineupPaste(b.lines.join('\n'));
    if(!parsed.parsedCount){
      emptyHeaders++;
      continue;
    }
    const casaHeader=isInvalidPastedClubPlaceholder(b.casaRaw)?'':b.casaRaw;
    const foraHeader=isInvalidPastedClubPlaceholder(b.foraRaw)?'':b.foraRaw;
    games.push({
      data:b.data,
      casaRaw:casaHeader||parsed.sides.casa.clubName||'',
      foraRaw:foraHeader||parsed.sides.fora.clubName||'',
      estadioRaw:b.estadioRaw||'',
      publico:b.publico??null,
      rodadaRaw:b.rodadaRaw||'',
      parsed
    });
  }
  // Se o lote usa o Formato 2 (contém eventos de gol/assistência em ao menos um jogo),
  // partidas sem linhas de gol nesse mesmo lote são 0×0.
  if(games.some(g=>g.parsed.hasGoalEvents)){
    for(const g of games){
      if(!g.parsed.score)g.parsed.score={casa:0,fora:0};
    }
  }
  return {hasMatchHeaders:true,games,emptyHeaders,orphanLines};
}
function normalizeShirtVal(v){
  if(v==null||String(v).trim()==='')return '';
  const n=Number(String(v).trim());
  return Number.isInteger(n)&&n>=1&&n<=999?String(n):'';
}
function buildPlayerMatchInfo(pool){
  return pool.map(p=>({
    p,
    pk:normalizeExactPopularName(p.nome_popular),
    ps:normalizeShirtVal(p.numero_camisa)
  }));
}
function matchStrictLineupEntry(entry,info){
  const nameKey=normalizeExactPopularName(entry.nome);
  if(!nameKey)return null;
  const isCoach=entry.tipo==='tecnico';
  if(isCoach){
    const cands=info.filter(x=>x.pk===nameKey);
    return cands.length===1?cands[0].p:null;
  }
  // Regra estrita: jogador exige obrigatoriamente número da camisa E nome popular exatamente iguais.
  const shirt=normalizeShirtVal(entry.camisa);
  if(!shirt)return null;
  const cands=info.filter(x=>x.ps===shirt&&x.pk===nameKey);
  return cands.length===1?cands[0].p:null;
}
// Vínculos salvos: o ID do perfil no Transfermarkt é a chave principal (não muda com nome, camisa ou clube).
// Sem URL, vale clube + camisa + nome colado.
function transfermarktLinkKey(url){
  const m=String(url??'').match(/transfermarkt\.[^/]+\/[^/]+\/profil\/(spieler|trainer)\/(\d+)/i);
  return m?`tm:${m[1].toLowerCase()}:${m[2]}`:'';
}
function lineupLinkKeys(entry,clubId){
  const keys=[];
  const tm=transfermarktLinkKey(entry.url);
  if(tm)keys.push(tm);
  const nameKey=normalizeExactPopularName(entry.nome);
  if(clubId&&nameKey)keys.push(`nome:${clubId}:${entry.tipo==='tecnico'?'tecnico':normalizeShirtVal(entry.camisa)}:${nameKey}`);
  return keys;
}
function findLinkedPlayer(entry,clubId){
  const links=data.jogador_vinculos||[];
  const isCoach=entry.tipo==='tecnico';
  const tm=transfermarktLinkKey(entry.url);
  for(const key of lineupLinkKeys(entry,clubId)){
    const link=links.find(r=>r.chave===key);
    if(!link)continue;
    // Mesmo nome/camisa, mas outro perfil do Transfermarkt: é outra pessoa.
    if(tm&&key!==tm&&links.some(r=>r.jogador_id===link.jogador_id&&r.chave.startsWith('tm:')&&r.chave!==tm))continue;
    const player=get('jogadores',link.jogador_id);
    if(player&&(player.posicao==='Técnico')===isCoach)return player;
  }
  return null;
}
// Vínculo óbvio: mesma camisa e nomes compatíveis ("Aitor Paredes" ↔ "Paredes"),
// ou nome completo idêntico ao do perfil. Com mais de um candidato, não decide.
function findObviousPlayer(entry,clubId){
  const isCoach=entry.tipo==='tecnico';
  const links=data.jogador_vinculos||[];
  const tm=transfermarktLinkKey(entry.url);
  const tokens=v=>normalizePlayerKey(v).split(' ').filter(Boolean);
  const contains=(a,b)=>b.length>0&&b.every(t=>a.includes(t))&&b.some(t=>t.length>=3);
  const pool=data.jogadores.filter(p=>
    p.clube_id===clubId&&(p.posicao==='Técnico')===isCoach&&
    !(tm&&links.some(r=>r.jogador_id===p.id&&r.chave.startsWith('tm:')&&r.chave!==tm))
  );
  const sources=[entry.nome,entry.urlSlugName].map(tokens);
  const compatible=p=>[p.nome_popular,p.nome_completo].map(tokens).some(t=>sources.some(src=>contains(src,t)||contains(t,src)));
  const shirt=normalizeShirtVal(entry.camisa);
  const sameShirt=pool.filter(p=>(isCoach||(shirt&&normalizeShirtVal(p.numero_camisa)===shirt))&&compatible(p));
  if(sameShirt.length)return sameShirt.length===1?sameShirt[0]:null;
  const slug=tokens(entry.urlSlugName);
  if(slug.length<2)return null;
  const sameName=pool.filter(p=>[p.nome_popular,p.nome_completo].map(tokens).some(t=>t.length===slug.length&&contains(slug,t)));
  return sameName.length===1?sameName[0]:null;
}
async function saveLineupLink(entry,playerId){
  const rows=lineupLinkKeys(entry,entry.clubId).map(chave=>({chave,jogador_id:playerId}));
  if(!rows.length)return;
  const {data:saved,error}=await db.from('jogador_vinculos').upsert(rows,{onConflict:'chave'}).select('*');
  if(error){
    notify(`O jogador entrou na escalação, mas o vínculo não foi salvo: ${error.message||'falha de conexão'}`,true);
    return;
  }
  const keys=new Set(saved.map(r=>r.chave));
  data.jogador_vinculos=[...(data.jogador_vinculos||[]).filter(r=>!keys.has(r.chave)),...saved];
}
function matchLineupPerson(entry,clubId,usedIds=new Set()){
  if(!clubId)return null;
  const linked=findLinkedPlayer(entry,clubId);
  if(linked&&linked.clube_id===clubId&&!usedIds.has(linked.id))return linked;
  const isCoach=entry.tipo==='tecnico';
  const pool=data.jogadores.filter(p=>
    p.clube_id===clubId&&
    (isCoach?p.posicao==='Técnico':p.posicao!=='Técnico')&&
    !usedIds.has(p.id)
  );
  if(!pool.length)return null;
  const strict=matchStrictLineupEntry(entry,buildPlayerMatchInfo(pool));
  if(strict)return strict;
  const obvious=findObviousPlayer(entry,clubId);
  return obvious&&!usedIds.has(obvious.id)?obvious:null;
}
function matchLineupBatch(entries,clubId){
  const results=new Array(entries.length).fill(null);
  if(!clubId||!entries.length)return results;
  const basePool=data.jogadores.filter(p=>p.clube_id===clubId&&p.posicao!=='Técnico');
  if(!basePool.length)return results;
  const info=buildPlayerMatchInfo(basePool);
  const usedIds=new Set();
  const apply=find=>{
    const proposals=[];
    for(let i=0;i<entries.length;i++){
      if(results[i])continue;
      const candidate=find(entries[i]);
      if(candidate&&!usedIds.has(candidate.id))proposals.push({i,candidate});
    }
    const claimCount=new Map();
    for(const {candidate} of proposals){
      claimCount.set(candidate.id,(claimCount.get(candidate.id)||0)+1);
    }
    for(const {i,candidate} of proposals){
      if(claimCount.get(candidate.id)===1){
        results[i]=candidate;
        usedIds.add(candidate.id);
      }
    }
  };
  apply(entry=>{
    const linked=findLinkedPlayer(entry,clubId);
    return linked&&linked.clube_id===clubId?linked:null;
  });
  apply(entry=>matchStrictLineupEntry(entry,info));
  apply(entry=>findObviousPlayer(entry,clubId));
  return results;
}
function findPlayerInOtherClub(entry,excludeClubId){
  const isCoach=entry.tipo==='tecnico';
  const pool=data.jogadores.filter(p=>
    p.clube_id!==excludeClubId&&
    (isCoach?p.posicao==='Técnico':p.posicao!=='Técnico')
  );
  if(!pool.length)return null;
  return matchStrictLineupEntry(entry,buildPlayerMatchInfo(pool));
}
function diagnoseUnmatchedLineupEntry(entry,clubId,findAssignedSlot){
  const isCoach=entry.tipo==='tecnico';
  const nameKey=normalizeExactPopularName(entry.nome);
  const shirt=normalizeShirtVal(entry.camisa);
  if(!nameKey){
    return {messages:['Linha colada sem nome popular.'],otherClubPlayer:null};
  }
  const linked=findLinkedPlayer(entry,clubId);
  if(linked&&linked.clube_id!==clubId){
    return {messages:[`Há um vínculo salvo com "${linked.nome_popular}", que hoje está em outro clube.`],otherClubPlayer:linked};
  }
  if(linked){
    const usedSlot=findAssignedSlot?.(entry.side,linked.id);
    if(usedSlot)return {messages:[`Conflito: ${linked.nome_popular} (vínculo salvo) já está escalado em ${usedSlot}.`],otherClubPlayer:null};
  }
  if(!isCoach&&!shirt){
    return {messages:['Linha colada sem número da camisa (obrigatório junto com o nome popular exato).'],otherClubPlayer:null};
  }
  const pool=clubId?data.jogadores.filter(p=>
    p.clube_id===clubId&&(isCoach?p.posicao==='Técnico':p.posicao!=='Técnico')
  ):[];
  const exactMatches=pool.filter(p=>
    normalizeExactPopularName(p.nome_popular)===nameKey&&
    (isCoach||normalizeShirtVal(p.numero_camisa)===shirt)
  );
  if(exactMatches.length>1){
    return {
      messages:[`Ambiguidade no clube: ${exactMatches.length} cadastros com nome popular "${entry.nome}"${!isCoach?` e camisa #${shirt}`:''}. Resolva a duplicidade ou vincule manualmente.`],
      otherClubPlayer:null
    };
  }
  if(exactMatches.length===1){
    const usedSlot=findAssignedSlot?.(entry.side,exactMatches[0].id);
    if(usedSlot){
      return {
        messages:[`Conflito: ${exactMatches[0].nome_popular}${!isCoach?` (#${shirt})`:''} já está escalado em ${usedSlot}.`],
        otherClubPlayer:null
      };
    }
  }
  const messages=[];
  let shirtChangePlayer=null;
  if(!isCoach){
    const sameNameDiffShirt=pool.filter(p=>
      normalizeExactPopularName(p.nome_popular)===nameKey&&
      normalizeShirtVal(p.numero_camisa)!==shirt
    );
    if(sameNameDiffShirt.length){
      const desc=sameNameDiffShirt.map(p=>`"${p.nome_popular}" (${p.numero_camisa!=null?`#${p.numero_camisa}`:'sem camisa'})`).join(', ');
      messages.push(`Mesmo nome popular no clube (${desc}), mas camisa diverge de #${shirt} — não vinculado automaticamente.`);
      const availableSameName=sameNameDiffShirt.filter(p=>!findAssignedSlot?.(entry.side,p.id));
      if(availableSameName.length===1&&shirt)shirtChangePlayer=availableSameName[0];
    }
    const sameShirtDiffName=pool.filter(p=>
      normalizeShirtVal(p.numero_camisa)===shirt&&
      normalizeExactPopularName(p.nome_popular)!==nameKey
    );
    if(sameShirtDiffName.length){
      const desc=sameShirtDiffName.map(p=>`"${p.nome_popular}"`).join(', ');
      messages.push(`Camisa #${shirt} neste clube pertence a ${desc} (nome popular diferente) — não vinculado automaticamente.`);
    }
  }
  const otherClubPlayer=!exactMatches.length&&!shirtChangePlayer?findPlayerInOtherClub(entry,clubId):null;
  return {messages,otherClubPlayer,shirtChangePlayer};
}
function validatePastedLineupIntegrity(parsed,selectedClubs,{ignoreSides=[],campId=''}={}){
  const errors=[], warnings=[];
  const allClubs=campId?matchClubOptions(campId):options('clubes');
  const campObj=campId?get('campeonatos',campId):null;
  const ignoredSet=new Set(ignoreSides);
  for(const side of ['casa','fora']){
    if(ignoredSet.has(side))continue;
    const bucket=parsed.sides[side];
    const hasEntries=bucket.starters.length||bucket.subs.length||bucket.coach;
    if(!hasEntries)continue;
    const label=side==='casa'?'Mandante':'Visitante';
    if(bucket.clubNames.length>1){
      errors.push(`${label}: há mais de um clube misturado nas linhas coladas (${bucket.clubNames.join(', ')}).`);
    }
    const selectedId=selectedClubs[side];
    if(selectedId&&bucket.clubName){
      const matchedClub=matchClubByPastedName(bucket.clubName,allClubs,{camp:campObj});
      if(matchedClub&&matchedClub.id!==selectedId){
        errors.push(`${label}: a escalação colada indica "${bucket.clubName}" (${matchedClub.label}), mas o clube selecionado na partida é "${name('clubes',selectedId)}". Verifique se a partida ou Casa/Fora estão corretos.`);
      }
    }
    const seenShirts=new Map();
    const dupShirts=[];
    for(const entry of [...bucket.starters,...bucket.subs]){
      const sh=normalizeShirtVal(entry.camisa);
      if(!sh)continue;
      if(seenShirts.has(sh)){
        dupShirts.push(`#${sh} (${seenShirts.get(sh)} e ${entry.nome||'Sem nome'})`);
      }else{
        seenShirts.set(sh,entry.nome||'Sem nome');
      }
    }
    if(dupShirts.length){
      errors.push(`${label}: número de camisa duplicado na escalação colada: ${dupShirts.join('; ')}.`);
    }
    if(bucket.starters.length>0&&bucket.starters.length<11){
      warnings.push(`${label} colado com ${bucket.starters.length} titular(es) em vez de 11`);
    }
    const subMarked=bucket.starters.filter(e=>e.substituido).length+bucket.subs.filter(e=>e.substituido).length;
    if(subMarked!==bucket.subs.length){
      warnings.push(`${label}: ${subMarked} substituído(s) marcado(s) para ${bucket.subs.length} reserva(s)`);
    }
  }
  const casaKey=normalizePlayerKey(parsed.sides.casa.clubName);
  const foraKey=normalizePlayerKey(parsed.sides.fora.clubName);
  if(casaKey&&foraKey&&casaKey===foraKey){
    errors.push(`Mandante e visitante na escalação colada têm o mesmo clube ("${parsed.sides.casa.clubName}").`);
  }
  if(parsed.ignoredLines.length){
    warnings.push(`${parsed.ignoredLines.length} linha(s) ignorada(s) por formato inválido`);
  }
  if(parsed.overflowLines.length){
    warnings.push(`${parsed.overflowLines.length} linha(s) excedente(s) além do limite de titulares/reservas/técnico`);
  }
  if(parsed.hasGoalEvents&&parsed.maxEventScore){
    const cG=(parsed.sides.casa.goals?.length||0)+(parsed.sides.casa.ownGoals||0);
    const fG=(parsed.sides.fora.goals?.length||0)+(parsed.sides.fora.ownGoals||0);
    if(cG!==parsed.maxEventScore.casa||fG!==parsed.maxEventScore.fora){
      warnings.push(`Placar das linhas de gol (${cG}×${fG}) difere do placar indicado (${parsed.maxEventScore.casa}×${parsed.maxEventScore.fora})`);
    }
  }
  return {errors,warnings};
}
function isFirstRound(rodada){return /^(?:rodada\s*)?0*1[ªº°]?$/i.test(String(rodada??'').trim())}
function formatThousandsInput(input,max=2147483647,maxMessage='Valor acima do limite permitido.'){
  const raw=input.value, caret=input.selectionStart??raw.length;
  const digitsBefore=raw.slice(0,caret).replace(/\D/g,'').length;
  const digits=raw.replace(/\D/g,'');
  const formatted=digits.replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  input.value=formatted;
  let position=0,seen=0;
  while(position<formatted.length&&seen<digitsBefore){if(/\d/.test(formatted[position]))seen++;position++}
  if(caret===raw.length)position=formatted.length;
  input.setSelectionRange(position,position);
  input.setCustomValidity(digits&&Number(digits)>max?maxMessage:'');
}
function formatAttendanceInput(input){formatThousandsInput(input,2147483647,'Informe um público de até 2.147.483.647.')}
function formatMarketValueInput(input){formatThousandsInput(input,999999999999,'Informe um valor de mercado válido.')}
function matchClubOptions(campId,excludeId){
  const camp=get('campeonatos',campId);
  const attachCountryDisplay=(list,alwaysShowCountry=false)=>{
    const counts=new Map();
    for(const c of list){
      const k=clubCoreTokens(c.label)[0]||normalizePlayerKey(c.label);
      counts.set(k,(counts.get(k)||0)+1);
    }
    return list.map(c=>{
      const full=get('clubes',c.id);
      const pais=full?.pais||'';
      const k=clubCoreTokens(c.label)[0]||normalizePlayerKey(c.label);
      const showPais=Boolean(pais&&(alwaysShowCountry||(counts.get(k)||0)>1));
      return {
        ...c,
        pais,
        display:showPais?`${c.label} (${pais})`:c.label,
        search:pais?`${c.label} ${pais}`:c.label
      };
    });
  };
  if(!camp)return attachCountryDisplay(options('clubes',x=>x.id!==excludeId),false);
  const campCountry=normalizeText(camp.pais);
  const isKnownRegion=Boolean(REGION_COUNTRIES[campCountry]||WORLD_REGIONS.has(campCountry));
  const compatible=options('clubes',x=>clubMatchesCampCountry(x,camp));
  const base=(!compatible.length&&!isKnownRegion&&campAllowsUnregisteredClub(camp))?options('clubes'):compatible;
  const list=excludeId?base.filter(x=>x.id!==excludeId):base;
  return attachCountryDisplay(list,isKnownRegion);
}
function stadiumClubOptions(pais){const target=normalizeText(pais);return target?options('clubes',x=>normalizeText(x.pais)===target):[]}
function stadiumClubIds(stadium){
  if(!stadium)return [];
  const ids=[], seen=new Set();
  const add=id=>{if(id&&!seen.has(id)){seen.add(id);ids.push(id)}};
  if(stadium.clube_id)add(stadium.clube_id);
  for(const r of (data.estadio_clubes||[])){
    if(r.estadio_id===stadium.id)add(r.clube_id);
  }
  return ids;
}
function stadiumClubsLabel(stadium){
  const ids=stadiumClubIds(stadium);
  return ids.length?ids.map(id=>name('clubes',id)).join(', '):'—';
}
function stadiumClubsField(key='stadium_club_pick'){
  return `<div class="stadium-clubs-field" data-stadium-clubs><label>Clubes mandantes${comboBox(key,[],'',true,'Digite para adicionar clube mandante')}</label><div class="stadium-clubs-chips" data-stadium-chips></div></div>`;
}
function bindStadiumClubsPicker(root,paisInput,initialClubIds=[],key='stadium_club_pick'){
  const chipsEl=root.querySelector('[data-stadium-chips]');
  let selectedIds=[...new Set((initialClubIds||[]).filter(Boolean))];
  const available=()=>stadiumClubOptions(paisInput.value).filter(c=>!selectedIds.includes(c.id));
  const renderChips=()=>{
    if(!chipsEl)return;
    if(!selectedIds.length){
      chipsEl.innerHTML='<span class="stadium-clubs-empty">Nenhum clube mandante adicionado. Pesquise acima para adicionar um ou mais clubes.</span>';
      return;
    }
    chipsEl.innerHTML=selectedIds.map(id=>{
      const club=get('clubes',id);
      if(!club)return '';
      return `<span class="club-chip">${img(club)}<span>${esc(club.nome)}</span><button type="button" class="chip-remove" data-remove-stadium-club="${esc(id)}" aria-label="Remover ${esc(club.nome)}">×</button></span>`;
    }).join('');
    chipsEl.querySelectorAll('[data-remove-stadium-club]').forEach(btn=>{
      btn.onclick=()=>{
        const id=btn.dataset.removeStadiumClub;
        selectedIds=selectedIds.filter(x=>x!==id);
        renderChips();
        clubCombo.validateSelection();
      };
    });
  };
  const clubCombo=bindCombo(root,key,available,id=>{
    if(!id)return;
    if(!selectedIds.includes(id))selectedIds.push(id);
    clubCombo.clear(false);
    renderChips();
    clubCombo.input.focus();
  },true,{
    includeAll:false,
    autoSelectOnBlur:true,
    emptyText:()=>{
      if(!normalizeText(paisInput.value))return 'Informe o país primeiro';
      const all=stadiumClubOptions(paisInput.value);
      if(!all.length)return 'Nenhum clube cadastrado para este país';
      if(available().length===0)return 'Todos os clubes deste país já foram adicionados';
      return 'Nenhum resultado';
    }
  });
  const sync=()=>{
    const validSet=new Set(stadiumClubOptions(paisInput.value).map(c=>c.id));
    selectedIds=selectedIds.filter(id=>validSet.has(id));
    renderChips();
    clubCombo.validateSelection();
  };
  paisInput.addEventListener('input',sync);
  paisInput.addEventListener('change',sync);
  sync();
  return {getIds:()=>selectedIds.slice(),input:clubCombo.input};
}
async function syncStadiumClubsInDb(stadiumId,clubIds,wasEdit){
  if(wasEdit){
    const delRes=await db.from('estadio_clubes').delete().eq('estadio_id',stadiumId);
    if(delRes.error){
      if(isMissingTableError(delRes.error)){
        if(clubIds.length>1)throw new Error('Execute migration_jogadores_escalacoes.sql no SQL Editor do Supabase para vincular mais de um clube ao mesmo estádio.');
        return;
      }
      throw delRes.error;
    }
  }
  const rowsPayload=clubIds.map(clube_id=>({estadio_id:stadiumId,clube_id}));
  const insRes=await db.from('estadio_clubes').insert(rowsPayload).select('*');
  if(insRes.error){
    if(isMissingTableError(insRes.error)){
      if(clubIds.length>1)throw new Error('Execute migration_jogadores_escalacoes.sql no SQL Editor do Supabase para vincular mais de um clube ao mesmo estádio.');
      return;
    }
    throw insRes.error;
  }
  const savedLinks=insRes.data||rowsPayload;
  data.estadio_clubes=[...(data.estadio_clubes||[]).filter(r=>r.estadio_id!==stadiumId),...savedLinks];
}
function roundClubIds(games,campId,round,gameDate,editId){
  const key=String(round??'').trim().toLowerCase(),year=String(gameDate??'').slice(0,4);
  if(!campId||!key||!year)return new Set();
  const campObj=get('campeonatos',campId);
  if(campSupportsPhases(campObj))return new Set();
  const seasonKey=canonicalSeasonKey(seasonOf(gameDate,campObj));
  return new Set(games.filter(j=>j.id!==editId&&j.campeonato_id===campId&&canonicalSeasonKey(gameSeason(j))===seasonKey&&String(j.rodada).trim().toLowerCase()===key).flatMap(j=>[j.casa_id,j.fora_id]).filter(Boolean));
}
function gameClubOptions(campId,excludeId,round,gameDate,editId){const blocked=roundClubIds(data.jogos,campId,round,gameDate,editId);return matchClubOptions(campId,excludeId).filter(x=>!blocked.has(x.id))}
function bindPaste(root, state={get:()=>image,set:v=>{image=v}}, message=notify, {onManualChange=()=>{},asPlayerSticker=false,asLogoSticker=false}={}){
  const el=root.querySelector('.paste');
  let generation=0, loading=false, loadingLabel='', failedUrl=null, retryFn=null;
  const imgClass=asPlayerSticker?' class="player-sticker"':asLogoSticker?' class="logo-sticker"':'';
  function draw(){
    const value=state.get();
    el.classList.toggle('is-loading',loading&&!value);
    if(value&&!loading){
      el.innerHTML=`<img src="${esc(value)}" alt="Imagem colada"${imgClass} referrerpolicy="no-referrer"><span>Ctrl+V para substituir</span>`;
    }else if(loading){
      el.innerHTML=`<span>${esc(loadingLabel||'Carregando foto vinculada…')}</span>`;
    }else if(failedUrl){
      el.innerHTML=`<div class="paste-fallback"><span>Foto bloqueada pelo site de origem · cole com Ctrl+V ou</span><a class="paste-link" href="${esc(failedUrl)}" target="_blank" rel="noopener noreferrer">Abrir foto</a><button type="button" class="secondary paste-retry">Tentar novamente</button></div>`;
      el.querySelector('.paste-retry')?.addEventListener('click',e=>{e.stopPropagation();retryFn?.()});
    }else{
      el.innerHTML='Clique aqui e cole a imagem (Ctrl+V)';
    }
  }
  draw();
  el.onpaste=async e=>{
    e.preventDefault();
    const file=[...e.clipboardData.items].find(i=>i.type.startsWith('image/'))?.getAsFile();
    if(file){
      const current=++generation;
      loading=asPlayerSticker;loadingLabel=asPlayerSticker?'Recortando foto em figurinha…':'';failedUrl=null;retryFn=null;
      onManualChange();
      if(loading)draw();
      try{
        const webp=asPlayerSticker?await imageBlobToPlayerSticker(file):await imageBlobToWebp(file,{trimTransparent:asLogoSticker});
        if(current!==generation||!el.isConnected)return;
        loading=false;loadingLabel='';
        state.set(webp);draw();message(asPlayerSticker?'Figurinha pronta para salvar.':'Imagem pronta para salvar.');root.querySelector('button[type="submit"]')?.focus();
      }catch(err){
        if(current===generation){loading=false;loadingLabel='';draw();message('Não foi possível ler a imagem.',true)}
      }
      return;
    }
    const pastedText=e.clipboardData?.getData('text/plain')?.trim()||'';
    const urlMatch=pastedText.match(/^https?:\/\/\S+$/i);
    if(!urlMatch){message('Copie uma imagem ou URL de imagem antes de colar.',true);return}
    const current=++generation;
    loading=true;loadingLabel=asPlayerSticker?'Baixando e recortando foto em figurinha…':'Carregando imagem da URL…';failedUrl=null;retryFn=null;
    onManualChange();
    draw();
    const loaded=await fetchPhotoAsImage(urlMatch[0],{asPlayerSticker,asLogoSticker});
    if(current!==generation||!el.isConnected)return;
    loading=false;loadingLabel='';
    if(loaded){
      state.set(loaded);draw();message(asPlayerSticker?'Figurinha carregada e pronta para salvar.':'Imagem carregada e pronta para salvar.');root.querySelector('button[type="submit"]')?.focus();
    }else{
      draw();message('Não foi possível carregar a imagem dessa URL.',true);
    }
  };
  const clear=(manual=true)=>{generation++;loading=false;loadingLabel='';failedUrl=null;retryFn=null;state.set(null);if(manual)onManualChange();draw()};
  const set=(val)=>{generation++;loading=false;loadingLabel='';failedUrl=null;retryFn=null;state.set(val||null);draw()};
  const setLoading=(flag)=>{loading=Boolean(flag);loadingLabel=asPlayerSticker?'Carregando e recortando foto em figurinha…':'Carregando foto vinculada…';if(loading){failedUrl=null;retryFn=null}draw()};
  const setFailed=(url,onRetry)=>{loading=false;loadingLabel='';failedUrl=url||null;retryFn=onRetry||null;draw()};
  root.querySelector('[data-clear-image]').onclick=()=>clear(true);
  return {draw,clear:()=>clear(false),set,setLoading,setFailed};
}
function openStadiumDialog(homeId,campId,onSaved,prefill={}){
  if(busy||document.querySelector('#stadium-dialog'))return;
  const home=get('clubes',homeId),camp=get('campeonatos',campId),dialog=document.createElement('dialog');
  const initialNome=String(prefill?.nome??'').trim();
  const initialPais=home?.pais??camp?.pais??'',initialClubs=stadiumClubOptions(initialPais),initialClubIds=initialClubs.some(c=>c.id===homeId)?[homeId]:[];
  dialog.id='stadium-dialog';dialog.setAttribute('aria-labelledby','stadium-dialog-title');
  dialog.innerHTML=`<div class="dialog-header"><div><h2 id="stadium-dialog-title">Cadastrar estádio</h2><p>Cadastre sem sair do registro da partida.</p></div><button type="button" class="secondary dialog-close" aria-label="Fechar">×</button></div><form><div class="formgrid">${field('Nome','nome',initialNome)}${field('País','pais',initialPais)}${field('Capacidade','capacidade','','number','min="1" max="2147483647" step="1"')}${stadiumClubsField('dialog_stadium_club_pick')}</div><p>Foto do estádio</p><div class="paste" tabindex="0" role="group" aria-label="Cole a foto do estádio"></div><div class="dialog-message" role="status" hidden></div><div class="actions"><button type="submit">Salvar estádio</button><button type="button" class="secondary" data-clear-image>Remover imagem</button><button type="button" class="secondary" data-cancel-stadium>Cancelar</button></div></form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]'),messageEl=dialog.querySelector('.dialog-message');
  let photo=null,saving=false,saved=null;
  const message=(text,error=false)=>{messageEl.textContent=text;messageEl.hidden=!text;messageEl.classList.toggle('error',error)};
  bindPaste(dialog,{get:()=>photo,set:v=>{photo=v}},message);
  const clubPicker=bindStadiumClubsPicker(dialog,form.elements.namedItem('pais'),initialClubIds,'dialog_stadium_club_pick');
  const cancel=()=>{if(!saving)dialog.close()};
  dialog.querySelector('.dialog-close').onclick=cancel;
  dialog.querySelector('[data-cancel-stadium]').onclick=cancel;
  dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
  dialog.addEventListener('close',()=>{dialog.remove();if(saved)onSaved(saved)},{once:true});
  form.onsubmit=async e=>{
    e.preventDefault();if(saving)return;
    const v=Object.fromEntries(new FormData(form));
    const clubIds=clubPicker.getIds();
    const payload={nome:v.nome.trim(),pais:v.pais.trim(),clube_id:clubIds[0]||'',capacidade:Number(v.capacidade),imagem:photo};
    if(!payload.nome||!payload.pais||!clubIds.length||clubIds.some(id=>!get('clubes',id))||!Number.isInteger(payload.capacidade)||payload.capacidade<1||payload.capacidade>2147483647){message('Preencha nome, país, ao menos um clube cadastrado e capacidade válida.',true);if(!clubIds.length)clubPicker.input.focus();return}
    const validIds=new Set(stadiumClubOptions(payload.pais).map(c=>c.id));
    if(clubIds.some(id=>!validIds.has(id))){message('Todos os clubes selecionados precisam pertencer ao país informado.',true);return}
    saving=true;submit.disabled=true;submit.textContent='Salvando…';dialog.querySelectorAll('button[type=button]').forEach(b=>b.disabled=true);message('');
    let insertedId=null;
    try{
      const {data:row,error}=await db.from('estadios').insert(payload).select('*').single();
      if(error)throw error;if(!row?.id)throw new Error('O banco não retornou o estádio cadastrado.');
      insertedId=row.id;
      await syncStadiumClubsInDb(row.id,clubIds,false);
      if(row.imagem!==undefined)cacheImageLocally('estadios',row.id,row.imagem);
      data.estadios=[...data.estadios.filter(s=>s.id!==row.id),row];
      scheduleCachePersist(['estadios','estadio_clubes']);
      saved=row;dialog.close();
    }catch(error){
      if(insertedId){try{await db.from('estadios').delete().eq('id',insertedId)}catch{}}
      message(error.code==='23505'?'Esse estádio já está cadastrado para o clube.':error.message||'Não foi possível salvar o estádio.',true);
    }
    finally{saving=false;submit.disabled=false;submit.textContent='Salvar estádio';dialog.querySelectorAll('button[type=button]').forEach(b=>b.disabled=false)}
  };
  dialog.showModal();form.elements.namedItem('nome').focus();
}

function openPlayerDialog(defaultClubId,onSaved,prefill={}){
  if(busy||document.querySelector('#player-dialog'))return;
  const clubs=options('clubes'),clubId=clubs.some(c=>c.id===defaultClubId)?defaultClubId:'';
  const initNome=prefill?.nome_popular||'';
  const initPos=PLAYER_POSITIONS.includes(prefill?.posicao)?prefill.posicao:'';
  const initShirt=prefill?.numero_camisa??'';
  const safeUrl=prefill?.url&&/^https?:\/\/\S+$/i.test(prefill.url)?prefill.url:'';
  const expectedEntry=prefill?.expectedLineupEntry||null;
  const dialog=document.createElement('dialog');
  dialog.id='player-dialog';dialog.setAttribute('aria-labelledby','player-dialog-title');
  dialog.innerHTML=`<div class="dialog-header"><div><h2 id="player-dialog-title">${initPos==='Técnico'?'Cadastrar técnico':'Cadastrar jogador'}</h2><p>Cadastre sem sair do registro da partida.${safeUrl?` <a class="paste-link" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Abrir perfil ↗</a>`:''}</p></div><button type="button" class="secondary dialog-close" aria-label="Fechar">×</button></div><form>${quickPasteMarkup()}<div class="formgrid">${field('Nome popular','nome_popular',initNome)}${field('Nome completo','nome_completo','','text','',false)}${positionSelect(initPos)}${field('Data de nascimento','data_nascimento','','date','',false)}${field('Nacionalidade','nacionalidade','','text','',false)}${field('Valor de mercado (€)','valor_mercado','','text','inputmode="numeric" autocomplete="off" placeholder="20.000.000" pattern="[0-9.]+"',false)}${combo('Clube','clube_id',clubs,clubId,false,'Digite para pesquisar')}${shirtNumberField(initShirt)}</div><div class="dialog-warning" data-player-dialog-warn role="alert" hidden></div><p>Foto do jogador</p><div class="paste" tabindex="0" role="group" aria-label="Cole a foto do jogador"></div><div class="dialog-message" role="status" hidden></div><div class="actions"><button type="submit">Salvar jogador</button><button type="button" class="secondary" data-clear-image>Remover imagem</button><button type="button" class="secondary" data-cancel-player>Cancelar</button></div></form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]'),messageEl=dialog.querySelector('.dialog-message'),warnEl=dialog.querySelector('[data-player-dialog-warn]'),valueInput=form.elements.namedItem('valor_mercado');
  valueInput.addEventListener('input',()=>formatMarketValueInput(valueInput));
  let photo=null,saving=false,saved=null;
  const message=(text,error=false)=>{messageEl.textContent=text;messageEl.hidden=!text;messageEl.classList.toggle('error',error)};
  const syncDialogWarnings=()=>{
    const warns=[];
    const curNome=form.elements.namedItem('nome_popular').value.trim();
    const curPos=form.elements.namedItem('posicao').value;
    const curShirt=normalizeShirtVal(form.elements.namedItem('numero_camisa').value);
    const curClubId=form.elements.namedItem('clube_id').value;
    if(expectedEntry){
      const isCoach=expectedEntry.tipo==='tecnico';
      if(curClubId&&curClubId!==expectedEntry.clubId){
        warns.push(`Clube diferente da escalação: esperado "${name('clubes',expectedEntry.clubId)}".`);
      }
      if(curPos&&((isCoach&&curPos!=='Técnico')||(!isCoach&&curPos==='Técnico'))){
        warns.push(`Função diferente da escalação: esperado ${isCoach?'Técnico':'Jogador de linha/goleiro'}.`);
      }
      if(curNome&&expectedEntry.nome&&normalizeExactPopularName(curNome)!==normalizeExactPopularName(expectedEntry.nome)){
        warns.push(`Nome popular diverge da escalação colada ("${expectedEntry.nome}" ≠ "${curNome}").`);
      }
      const expShirt=normalizeShirtVal(expectedEntry.camisa);
      if(!isCoach&&expShirt&&curShirt!==expShirt){
        warns.push(`Camisa diverge da escalação colada (#${expShirt} ≠ ${curShirt?`#${curShirt}`:'sem camisa'}).`);
      }
    }
    if(curClubId&&curShirt&&curPos!=='Técnico'){
      const sameShirt=findSameShirtPlayersInClub(curClubId,curShirt);
      if(sameShirt.length){
        warns.push(`Atenção: a camisa #${curShirt} já está atribuída a ${sameShirt.map(p=>`"${p.nome_popular}"`).join(', ')} neste clube.`);
      }
    }
    if(!warns.length){warnEl.hidden=true;warnEl.innerHTML='';return}
    warnEl.innerHTML=warns.map(w=>`<p>${esc(w)}</p>`).join('');
    warnEl.hidden=false;
  };
  const pasteCtrl=bindPaste(dialog,{get:()=>photo,set:v=>{photo=v}},message,{asPlayerSticker:true});
  const clubCombo=bindCombo(dialog,'clube_id',()=>options('clubes'),syncDialogWarnings,false,{includeAll:false,autoSelectOnBlur:true});
  bindQuickPlayerPaste(form,{message,onClearImage:()=>pasteCtrl.clear(),onSetImage:v=>pasteCtrl.set(v),onLoadingImage:f=>pasteCtrl.setLoading(f),onFailedPhoto:(u,retry)=>pasteCtrl.setFailed(u,retry),hasImage:()=>Boolean(photo)});
  ['nome_popular','posicao','numero_camisa'].forEach(k=>{
    const el=form.elements.namedItem(k);
    el?.addEventListener('input',syncDialogWarnings);
    el?.addEventListener('change',syncDialogWarnings);
  });
  form.querySelector('[data-process-paste]')?.addEventListener('click',()=>setTimeout(syncDialogWarnings,0));
  form.querySelector('[data-quick-paste]')?.addEventListener('paste',()=>setTimeout(syncDialogWarnings,50));
  syncDialogWarnings();
  const cancel=()=>{if(!saving)dialog.close()};
  dialog.querySelector('.dialog-close').onclick=cancel;
  dialog.querySelector('[data-cancel-player]').onclick=cancel;
  dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
  dialog.addEventListener('close',()=>{dialog.remove();if(saved)onSaved(saved)},{once:true});
  form.onsubmit=async e=>{
    e.preventDefault();if(saving)return;
    const v=Object.fromEntries(new FormData(form));
    const valorDigits=String(v.valor_mercado??'').replace(/\./g,'');
    const valorNum=valorDigits===''?null:Number(valorDigits);
    const shirtRaw=String(v.numero_camisa??'').trim();
    const shirtNum=shirtRaw===''?null:Number(shirtRaw);
    const clubeId=v.clube_id||null;
    const payload={nome_popular:v.nome_popular.trim(),nome_completo:v.nome_completo.trim()||null,posicao:v.posicao,data_nascimento:v.data_nascimento||null,nacionalidade:v.nacionalidade.trim()||null,valor_mercado:valorNum,clube_id:clubeId,numero_camisa:shirtNum,imagem:photo};
    if(!payload.nome_popular||!PLAYER_POSITIONS.includes(payload.posicao)){
      message('Preencha nome popular e posição.',true);
      return;
    }
    if(valorNum!==null&&(!Number.isInteger(valorNum)||valorNum<0)){
      message('Informe um valor de mercado válido em euros.',true);
      return;
    }
    if(!clubeId||!get('clubes',clubeId)){
      message('Selecione um clube cadastrado.',true);
      clubCombo.input.focus();
      return;
    }
    if(shirtNum!==null&&(!Number.isInteger(shirtNum)||shirtNum<1||shirtNum>999)){
      message('Informe um número de camisa válido.',true);
      return;
    }
    if(expectedEntry){
      if(payload.clube_id!==expectedEntry.clubId){
        message(`Este cadastro foi aberto para o clube ${name('clubes',expectedEntry.clubId)} da escalação. Mantenha o mesmo clube.`,true);
        clubCombo.input.focus();
        return;
      }
      const isCoach=expectedEntry.tipo==='tecnico';
      if(isCoach&&payload.posicao!=='Técnico'){
        message('Este registro corresponde ao Técnico da escalação. Selecione a posição "Técnico".',true);
        return;
      }
      if(!isCoach&&payload.posicao==='Técnico'){
        message('Este registro corresponde a um jogador de linha/goleiro na escalação, não ao Técnico.',true);
        return;
      }
      const nameMatches=normalizeExactPopularName(payload.nome_popular)===normalizeExactPopularName(expectedEntry.nome);
      const expShirt=normalizeShirtVal(expectedEntry.camisa);
      const shirtMatches=isCoach||(!expShirt&&payload.numero_camisa==null)||(expShirt&&normalizeShirtVal(payload.numero_camisa)===expShirt);
      if(!nameMatches||!shirtMatches){
        const pastedLabel=`${expShirt?`#${expShirt} `:''}${expectedEntry.nome||'Sem nome'}`;
        const formLabel=`${payload.numero_camisa!=null?`#${payload.numero_camisa} `:''}${payload.nome_popular}`;
        if(!confirm(`ATENÇÃO: os dados preenchidos divergem da escalação colada!\n\nEscalação colada: ${pastedLabel}\nCadastro atual: ${formLabel}\n\nPara reconhecimento automático nas escalações, o número da camisa e o nome popular precisam ser exatamente iguais.\n\nDeseja salvar e inserir este registro mesmo assim?`)){
          return;
        }
      }
    }
    const dup=findDuplicatePlayerInClub(payload);
    if(dup){
      message(`O jogador "${dup.nome_completo}" (${date(dup.data_nascimento)}) já está cadastrado no clube ${name('clubes',payload.clube_id)}.`,true);
      return;
    }
    const dupKey=findDuplicateLineupKeyInClub(payload);
    if(dupKey){
      message(`Já existe "${dupKey.nome_popular}"${dupKey.numero_camisa!=null?` (#${dupKey.numero_camisa})`:''} cadastrado no clube ${name('clubes',payload.clube_id)}.`,true);
      return;
    }
    saving=true;submit.disabled=true;submit.textContent='Salvando…';dialog.querySelectorAll('button[type=button]').forEach(b=>b.disabled=true);message('');
    try{
      const {data:row,error}=await db.from('jogadores').insert(payload).select('*').single();
      if(error)throw error;
      if(!row?.id)throw new Error('O banco não retornou o jogador cadastrado.');
      if(row.imagem!==undefined)cacheImageLocally('jogadores',row.id,row.imagem);
      data.jogadores=[...data.jogadores.filter(p=>p.id!==row.id),row];
      scheduleCachePersist(['jogadores']);
      saved=row;
      dialog.close();
    }catch(error){
      message(isMissingTableError(error)?'Execute migration_jogadores_escalacoes.sql no Supabase antes de cadastrar jogadores.':error.code==='23505'?'Esse jogador já está cadastrado neste clube.':(error.message||'Não foi possível salvar o jogador.'),true);
    }finally{
      saving=false;submit.disabled=false;submit.textContent='Salvar jogador';dialog.querySelectorAll('button[type=button]').forEach(b=>b.disabled=false);
    }
  };
  dialog.showModal();(form.querySelector('[data-quick-paste]')||form.elements.namedItem('nome_popular')).focus();
}

function openBulkPlayerEditDialog(selectedIds,onSaved){
  if(busy||document.querySelector('#bulk-player-dialog'))return;
  const players=[...selectedIds]
    .map(id=>get('jogadores',id))
    .filter(p=>p&&!p._pending)
    .sort((a,b)=>a.nome_popular.localeCompare(b.nome_popular,'pt-BR'));
  if(!players.length){
    notify('Selecione ao menos um jogador salvo para editar em massa.',true);
    return;
  }
  const clubs=options('clubes');
  const dialog=document.createElement('dialog');
  dialog.id='bulk-player-dialog';
  dialog.setAttribute('aria-labelledby','bulk-player-dialog-title');
  dialog.innerHTML=`
    <div class="dialog-header">
      <div>
        <h2 id="bulk-player-dialog-title">Edição em massa de jogadores</h2>
        <p>Altere somente a posição e/ou o clube dos jogadores selecionados. Deixe um campo sem alteração para manter o valor atual.</p>
      </div>
      <button type="button" class="secondary dialog-close" aria-label="Fechar">×</button>
    </div>
    <form>
      <div class="bulk-section">
        <div class="bulk-section-head">
          <span>Jogadores selecionados (<span data-bulk-player-count>${players.length}</span>)</span>
          <label class="no-club-check"><input type="checkbox" data-bulk-toggle-all checked><span>Todos</span></label>
        </div>
        <div class="no-club-list">
          ${players.map(p=>`<label class="no-club-chip"><input type="checkbox" data-bulk-player-id="${esc(p.id)}" checked><span><strong>${esc(p.nome_popular)}</strong>${p.posicao?` · ${esc(p.posicao)}`:''} · ${esc(p.clube_id?name('clubes',p.clube_id):'Sem clube')}</span></label>`).join('')}
        </div>
      </div>
      <div class="formgrid">
        <label>Posição
          <select name="posicao">
            <option value="">Manter posição atual (não alterar)</option>
            ${PLAYER_POSITIONS.map(pos=>`<option value="${esc(pos)}">${esc(pos)}</option>`).join('')}
          </select>
        </label>
        ${combo('Clube','bulk_clube_id',clubs,'',true,'Manter clube atual (não alterar)')}
      </div>
      <div class="bulk-preview" data-bulk-preview></div>
      <div class="dialog-message" role="status" hidden></div>
      <div class="actions">
        <button type="submit">Aplicar alterações (${players.length})</button>
        <button type="button" class="secondary" data-cancel-bulk>Cancelar</button>
      </div>
    </form>
  `;
  document.body.append(dialog);
  const form=dialog.querySelector('form');
  const submit=form.querySelector('[type=submit]');
  const messageEl=dialog.querySelector('.dialog-message');
  const previewEl=dialog.querySelector('[data-bulk-preview]');
  const countEl=dialog.querySelector('[data-bulk-player-count]');
  const toggleAll=dialog.querySelector('[data-bulk-toggle-all]');
  const checks=[...dialog.querySelectorAll('[data-bulk-player-id]')];
  const posSelect=form.elements.namedItem('posicao');
  let saving=false, result=null;
  const message=(text,error=false)=>{messageEl.textContent=text;messageEl.hidden=!text;messageEl.classList.toggle('error',error)};
  const syncPreview=()=>{
    const activeCount=checks.filter(c=>c.checked).length;
    countEl.textContent=String(activeCount);
    toggleAll.checked=activeCount===checks.length;
    toggleAll.indeterminate=activeCount>0&&activeCount<checks.length;
    if(!saving){
      submit.textContent=`Aplicar alterações (${activeCount})`;
      submit.disabled=activeCount===0;
    }
    const newPos=posSelect.value.trim();
    const newClubId=clubCombo.hidden.value.trim();
    const parts=[];
    if(newPos)parts.push(`Posição → <strong>${esc(newPos)}</strong>`);
    if(newClubId)parts.push(`Clube → <strong>${esc(name('clubes',newClubId))}</strong>`);
    if(!parts.length){
      previewEl.classList.remove('has-changes');
      previewEl.textContent='Selecione uma nova posição e/ou um novo clube para aplicar.';
    }else{
      previewEl.classList.add('has-changes');
      previewEl.innerHTML=`Será aplicado em <strong>${activeCount}</strong> ${activeCount===1?'jogador':'jogadores'}: ${parts.join(' · ')}`;
    }
  };
  const clubCombo=bindCombo(dialog,'bulk_clube_id',()=>options('clubes'),syncPreview,true,{
    allLabel:'Manter clube atual (não alterar)',
    autoSelectOnBlur:true,
    onClear:syncPreview
  });
  posSelect.addEventListener('change',syncPreview);
  toggleAll.onchange=()=>{checks.forEach(c=>{c.checked=toggleAll.checked});syncPreview()};
  checks.forEach(c=>{c.onchange=syncPreview});
  syncPreview();
  const cancel=()=>{if(!saving)dialog.close()};
  dialog.querySelector('.dialog-close').onclick=cancel;
  dialog.querySelector('[data-cancel-bulk]').onclick=cancel;
  dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
  dialog.addEventListener('close',()=>{dialog.remove();if(result)onSaved(result)},{once:true});
  form.onsubmit=async e=>{
    e.preventDefault();
    if(saving)return;
    const activeIds=checks.filter(c=>c.checked).map(c=>c.dataset.bulkPlayerId);
    if(!activeIds.length){
      message('Selecione ao menos um jogador para aplicar a edição em massa.',true);
      return;
    }
    const newPos=posSelect.value.trim();
    const clubText=clubCombo.input.value.trim();
    const newClubId=clubCombo.hidden.value.trim();
    if(clubText&&!newClubId){
      message('Selecione um clube da lista ou deixe o campo em branco para manter o clube atual.',true);
      clubCombo.input.focus();
      return;
    }
    if(newPos&&!PLAYER_POSITIONS.includes(newPos)){
      message('Selecione uma posição válida.',true);
      posSelect.focus();
      return;
    }
    if(newClubId&&!get('clubes',newClubId)){
      message('Selecione um clube cadastrado.',true);
      clubCombo.input.focus();
      return;
    }
    if(!newPos&&!newClubId){
      message('Selecione ao menos a nova posição ou o novo clube para aplicar a edição em massa.',true);
      posSelect.focus();
      return;
    }
    const updatePayload={};
    if(newPos)updatePayload.posicao=newPos;
    if(newClubId)updatePayload.clube_id=newClubId;

    let validIds=[];
    const skippedDups=[];
    if(newClubId){
      const seenKeys=new Set();
      const seenLineupKeys=new Set();
      for(const id of activeIds){
        const pl=get('jogadores',id);
        if(!pl)continue;
        const fullName=normalizeText(pl.nome_completo).replace(/\s+/g,' ');
        const dob=String(pl.data_nascimento??'').trim();
        const batchKey=fullName&&dob?`${fullName}|${dob}`:'';
        const effPos=newPos||pl.posicao;
        const popKey=normalizeExactPopularName(pl.nome_popular);
        const shirtVal=normalizeShirtVal(pl.numero_camisa);
        const lineupKey=effPos==='Técnico'?(popKey?`coach|${popKey}`:''):(popKey&&shirtVal?`player|${shirtVal}|${popKey}`:'');
        const dup=findDuplicatePlayerInClub({nome_completo:pl.nome_completo,data_nascimento:pl.data_nascimento,clube_id:newClubId},pl.id);
        const dupKey=findDuplicateLineupKeyInClub({nome_popular:pl.nome_popular,numero_camisa:pl.numero_camisa,posicao:effPos,clube_id:newClubId},pl.id);
        if(dup||dupKey||(batchKey&&seenKeys.has(batchKey))||(lineupKey&&seenLineupKeys.has(lineupKey))){
          skippedDups.push(pl.nome_popular);
        }else{
          if(batchKey)seenKeys.add(batchKey);
          if(lineupKey)seenLineupKeys.add(lineupKey);
          validIds.push(id);
        }
      }
      if(!validIds.length){
        message(`Todos os jogadores selecionados já estão cadastrados no clube ${name('clubes',newClubId)}.`,true);
        return;
      }
    }else{
      validIds=activeIds.filter(id=>Boolean(get('jogadores',id)));
    }
    if(!validIds.length){
      message('Nenhum jogador válido encontrado para atualizar.',true);
      return;
    }

    saving=true;
    submit.disabled=true;
    submit.textContent='Salvando…';
    dialog.querySelectorAll('button[type=button]').forEach(b=>b.disabled=true);
    message('');
    try{
      const updatedRows=[];
      for(let i=0;i<validIds.length;i+=50){
        const chunk=validIds.slice(i,i+50);
        const {data:rows,error}=await db.from('jogadores').update(updatePayload).in('id',chunk).select('*');
        if(error)throw error;
        if(rows?.length)updatedRows.push(...rows);
      }
      const byId=new Map(updatedRows.map(r=>[r.id,r]));
      data.jogadores=data.jogadores.map(p=>byId.get(p.id)||p);
      scheduleCachePersist(['jogadores']);
      result={updatedIds:validIds,updatedCount:validIds.length,skippedDups,updatePayload};
      dialog.close();
    }catch(err){
      const msg=isMissingTableError(err)
        ?'Execute migration_jogadores_escalacoes.sql no SQL Editor do Supabase antes de salvar.'
        :err.code==='23505'
          ?'Um ou mais jogadores selecionados já estão cadastrados no clube escolhido.'
          :(err.message||'Não foi possível aplicar a edição em massa.');
      message(msg,true);
    }finally{
      saving=false;
      if(!result){
        dialog.querySelectorAll('button[type=button]').forEach(b=>b.disabled=false);
        syncPreview();
      }
    }
  };
  dialog.showModal();
  posSelect.focus();
}

async function save(t,payload,extra=null){
  if(page==='cadastros'&&t==='jogadores'&&!edit){
    saveNewPlayerInstant(payload);
    return;
  }
  if(busy)return;
  busy=true;
  const submitBtn=content.querySelector('form button[type="submit"]');
  const prevBtnText=submitBtn?.textContent;
  if(submitBtn){submitBtn.disabled=true;submitBtn.textContent='Salvando…'}
  const wasEdit=Boolean(edit);
  let insertedStadiumId=null,insertedCampId=null,capacityChangedId=null;
  const prevCapacity=t==='estadios'&&edit?get('estadios',edit)?.capacidade:null;
  try{
    let dbPayload=payload;
    if(t==='campeonatos'&&(dbPayload.formato===null||dbPayload.formato==='pontos_corridos')&&!data.campeonatos.some(c=>Object.prototype.hasOwnProperty.call(c,'formato'))&&futureSchemaPending){
      const {formato,...rest}=dbPayload;
      dbPayload=rest;
    }
    const runSave=p=>edit?db.from(t).update(p).eq('id',edit).select('*').single():db.from(t).insert(p).select('*').single();
    let {data:row,error}=await runSave(dbPayload);
    // Compatibilidade antes de executar migration_formatos_clube_avulso.sql (banco antigo usa null para pontos corridos)
    if(error&&t==='campeonatos'&&dbPayload.formato==='pontos_corridos'&&error.code==='23514'){
      const retry=await runSave({...dbPayload,formato:null});
      row=retry.data;error=retry.error;
    }
    if(error)throw error;
    if(t==='estadios'&&row?.id&&extra?.clubIds?.length){
      if(!wasEdit)insertedStadiumId=row.id;
      await syncStadiumClubsInDb(row.id,extra.clubIds,wasEdit);
    }
    if(t==='campeonatos'&&row?.id&&Array.isArray(extra?.phaseRules)){
      const hasExistingRules=wasEdit&&championshipPhaseRules(row.id).length>0;
      if(extra.phaseRules.length||hasExistingRules){
        if(!wasEdit)insertedCampId=row.id;
        await syncChampionshipPhaseRulesInDb(row.id,extra.phaseRules,wasEdit);
      }
    }
    if(prevCapacity!=null&&row?.capacidade!==prevCapacity)capacityChangedId=row.id;
    edit=null;image=null;
    if(row?.id){
      if(LAZY_IMAGE_TABLES.has(t)&&row.imagem!==undefined)cacheImageLocally(t,row.id,row.imagem);
      data[t]=wasEdit?data[t].map(r=>r.id===row.id?row:r):[...data[t].filter(r=>r.id!==row.id),row];
      scheduleCachePersist(t==='estadios'?['estadios','estadio_clubes']:t==='campeonatos'?['campeonatos','campeonato_fases']:[t]);
    }else{
      await load();
    }
    render();
    notify('Registro salvo com sucesso.');
    if(page==='cadastros'&&(t==='clubes'||t==='estadios'))content.querySelector('form input[name="nome"]')?.focus();
    else if(page==='cadastros'&&t==='jogadores')(content.querySelector('form [data-quick-paste]')||content.querySelector('form input[name="nome_popular"]'))?.focus();
  }catch(e){
    if(insertedStadiumId){try{await db.from('estadios').delete().eq('id',insertedStadiumId)}catch{}}
    if(insertedCampId){try{await db.from('campeonatos').delete().eq('id',insertedCampId)}catch{}}
    if(submitBtn?.isConnected){submitBtn.disabled=false;submitBtn.textContent=prevBtnText}
    const migrationHint=t==='campeonatos'&&(isMissingTableError(e)||isMissingColumnError(e))
      ?'Execute o arquivo migration_campeonato_temporada_escalacoes.sql no SQL Editor do Supabase antes de salvar as novas configurações do campeonato.'
      :isMissingTableError(e)
        ?'Execute migration_jogadores_escalacoes.sql no SQL Editor do Supabase antes de salvar.'
        :e.code==='23505'&&t==='jogadores'
          ?'Esse jogador já está cadastrado neste clube.'
          :e.message;
    notify(migrationHint,true);
  }finally{busy=false}
  if(capacityChangedId&&outdatedGames(get('estadios',capacityChangedId)).length)await syncStadiumCapacity(capacityChangedId);
}
function outdatedGames(stadium){return stadium?data.jogos.filter(j=>!j._pending&&j.estadio_id===stadium.id&&j.capacidade!==stadium.capacidade):[]}
async function syncStadiumCapacity(stadiumId){
  const stadium=get('estadios',stadiumId),games=outdatedGames(stadium);
  if(!games.length||busy)return;
  const manual=games.filter(j=>j.ocupacao_manual!=null).length;
  if(!confirm(`Atualizar ${games.length} jogo(s) do estádio ${stadium.nome} para a capacidade de ${fmt(stadium.capacidade)}?\nA taxa de ocupação será recalculada.${manual?`\n${manual} jogo(s) com taxa manual mantêm o valor manual.`:''}`))return;
  busy=true;
  try{
    const {data:rows,error}=await db.from('jogos').update({capacidade:stadium.capacidade}).eq('estadio_id',stadiumId).neq('capacidade',stadium.capacidade).select('*');
    if(error)throw error;
    const byId=new Map(rows.map(r=>[r.id,r]));
    data.jogos=data.jogos.map(j=>byId.get(j.id)||j);
    scheduleCachePersist(['jogos']);
    render();
    notify(`${rows.length} jogo(s) atualizado(s).`);
  }catch(e){notify('Não foi possível atualizar os jogos. '+e.message,true)}
  finally{busy=false}
}
function openOccupancyDialog(gameId){
  const game=get('jogos',gameId);
  if(!game)return;
  const automatic=(game.capacidade&&game.publico!=null)?Number(game.publico)*100/Number(game.capacidade):null;
  const calcText=automatic===null?(game.publico==null?'Taxa calculada: — (público não informado)':'Taxa calculada: — (estádio sem capacidade cadastrada)'):`Taxa calculada: ${pct(automatic)} (${fmt(game.publico)} / ${fmt(game.capacidade)})`;
  const dialog=document.createElement('dialog');
  dialog.innerHTML=`<h2>Editar taxa de ocupação</h2><p>${esc(describe(game))}</p><p>${calcText}</p><form><label>Taxa manual (%)<input name="taxa" type="number" min="0" max="99999.99" step="0.01" required value="${esc(game.ocupacao_manual??game.ocupacao??'')}"></label><div class="actions"><button type="submit">Salvar</button>${game.ocupacao_manual!=null?'<button type="button" class="secondary" data-auto>Voltar ao automático</button>':''}<button type="button" class="secondary" data-close>Cancelar</button></div></form>`;
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove());
  const apply=async value=>{
    try{
      const {data:row,error}=await db.from('jogos').update({ocupacao_manual:value}).eq('id',gameId).select('*').single();
      if(error)throw error;
      data.jogos=data.jogos.map(j=>j.id===row.id?row:j);
      scheduleCachePersist(['jogos']);
      dialog.close();
      render();
      notify(value===null?'Taxa voltou ao cálculo automático.':'Taxa de ocupação atualizada.');
    }catch(e){dialog.close();notify('Não foi possível salvar a taxa. '+e.message,true)}
  };
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();apply(Number(e.target.elements.namedItem('taxa').value))};
  dialog.querySelector('[data-auto]')?.addEventListener('click',()=>apply(null));
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.showModal();
}
function getPlayerLinkedGamesMap(){
  const map=new Map();
  const link=(playerId,gameId)=>{
    if(!playerId||!gameId)return;
    if(!map.has(playerId))map.set(playerId,new Set());
    map.get(playerId).add(gameId);
  };
  for(const r of data.jogo_jogadores||[])link(r.jogador_id,r.jogo_id);
  for(const g of data.jogo_gols||[])link(g.jogador_id,g.jogo_id);
  for(const a of data.jogo_assistencias||[])link(a.jogador_id,a.jogo_id);
  for(const ev of data.jogo_gol_eventos||[]){link(ev.autor_id,ev.jogo_id);if(ev.assistente_id)link(ev.assistente_id,ev.jogo_id)}
  for(const j of data.jogos||[]){
    if(j.tecnico_casa_id)link(j.tecnico_casa_id,j.id);
    if(j.tecnico_fora_id)link(j.tecnico_fora_id,j.id);
  }
  return map;
}
function applyLocalDelete(t,ids){
  const idSet=new Set(ids);
  if(!idSet.size)return;
  data[t]=(data[t]||[]).filter(r=>!idSet.has(r.id));
  if(LAZY_IMAGE_TABLES.has(t)){
    for(const id of idSet)imageCache.delete(`${t}:${id}`);
    idbDeleteImages(t,[...idSet]);
  }
  const touched=[t];
  if(t==='estadios'){
    data.estadio_clubes=(data.estadio_clubes||[]).filter(r=>!idSet.has(r.estadio_id));
    touched.push('estadio_clubes');
  }else if(t==='campeonatos'){
    data.campeonato_fases=(data.campeonato_fases||[]).filter(r=>!idSet.has(r.campeonato_id));
    data.jogos_futuros=(data.jogos_futuros||[]).filter(r=>!idSet.has(r.campeonato_id));
    touched.push('campeonato_fases','jogos_futuros');
  }else if(t==='jogos'){
    data.jogo_jogadores=(data.jogo_jogadores||[]).filter(r=>!idSet.has(r.jogo_id));
    data.jogo_gols=(data.jogo_gols||[]).filter(r=>!idSet.has(r.jogo_id));
    data.jogo_assistencias=(data.jogo_assistencias||[]).filter(r=>!idSet.has(r.jogo_id));
    data.jogo_gol_eventos=(data.jogo_gol_eventos||[]).filter(r=>!idSet.has(r.jogo_id));
    touched.push('jogo_jogadores','jogo_gols','jogo_assistencias','jogo_gol_eventos');
  }else if(t==='jogadores'){
    for(const id of idSet)selectedPlayerIds.delete(id);
    if(lastSelectedPlayerId&&idSet.has(lastSelectedPlayerId))lastSelectedPlayerId=null;
  }
  scheduleCachePersist(touched);
}
function describeRecordForDelete(t,item){
  if(!item)return {title:'Excluir registro',label:'este registro',detail:''};
  if(t==='jogadores'){
    const club=item.clube_id?name('clubes',item.clube_id):'Sem clube';
    const parts=[item.posicao,club,item.numero_camisa!=null?`#${item.numero_camisa}`:''].filter(Boolean);
    return {title:'Excluir jogador',label:item.nome_popular||'Jogador',detail:parts.join(' · ')};
  }
  if(t==='jogos')return {title:'Excluir partida',label:describe(item),detail:date(item.data)};
  if(t==='jogos_futuros')return {title:item.adiado?'Excluir jogo adiado':'Excluir jogo futuro',label:`${name('clubes',item.casa_id)} x ${name('clubes',item.fora_id)}`,detail:`${name('campeonatos',item.campeonato_id)} · ${item.temporada} · Rodada ${item.rodada}`};
  if(t==='clubes')return {title:'Excluir clube',label:item.nome||'Clube',detail:item.pais||''};
  if(t==='estadios')return {title:'Excluir estádio',label:item.nome||'Estádio',detail:item.pais||''};
  if(t==='campeonatos')return {title:'Excluir campeonato',label:item.nome||'Campeonato',detail:item.pais||''};
  return {title:'Excluir registro',label:item.nome||'este registro',detail:''};
}
async function deleteIdsInDb(t,ids){
  const uniqueIds=[...new Set(ids.filter(Boolean))];
  const removedIds=[];
  const blockedIds=[];
  for(let i=0;i<uniqueIds.length;i+=50){
    const chunk=uniqueIds.slice(i,i+50);
    const {data:rows,error}=await db.from(t).delete().in('id',chunk).select('id');
    if(!error){
      const deletedSet=new Set((rows||[]).map(r=>r.id));
      for(const id of chunk){
        if(deletedSet.has(id))removedIds.push(id);
      }
      const missing=chunk.filter(id=>!deletedSet.has(id));
      if(missing.length){
        const {data:stillThere,error:checkErr}=await db.from(t).select('id').in('id',missing);
        if(checkErr)throw checkErr;
        const stillSet=new Set((stillThere||[]).map(r=>r.id));
        for(const id of missing){
          if(!stillSet.has(id))removedIds.push(id);
          else blockedIds.push(id);
        }
      }
      continue;
    }
    if(error.code==='23503'&&chunk.length>1){
      for(const id of chunk){
        const {data:oneRows,error:oneErr}=await db.from(t).delete().eq('id',id).select('id');
        if(!oneErr){
          if(oneRows?.length)removedIds.push(id);
          else{
            const {data:stillOne}=await db.from(t).select('id').eq('id',id).maybeSingle();
            if(!stillOne)removedIds.push(id);
            else blockedIds.push(id);
          }
        }else if(oneErr.code==='23503'){
          blockedIds.push(id);
        }else{
          throw oneErr;
        }
      }
      continue;
    }
    throw error;
  }
  return {removedIds,blockedIds};
}
function openBulkPlayerDeleteDialog(selectedIds,onDeleted){
  if(busy||document.querySelector('#bulk-delete-player-dialog'))return;
  const players=[...selectedIds]
    .map(id=>get('jogadores',id))
    .filter(p=>p&&!p._pending)
    .sort((a,b)=>a.nome_popular.localeCompare(b.nome_popular,'pt-BR'));
  if(!players.length){
    notify('Selecione ao menos um jogador salvo para excluir.',true);
    return;
  }
  const linkedMap=getPlayerLinkedGamesMap();
  const items=players.map(p=>({player:p,linkedCount:linkedMap.get(p.id)?.size||0}));
  const lockedItems=items.filter(it=>it.linkedCount>0);
  const deletableCount=items.length-lockedItems.length;
  const dialog=document.createElement('dialog');
  dialog.id='bulk-delete-player-dialog';
  dialog.setAttribute('aria-labelledby','bulk-delete-player-dialog-title');
  dialog.innerHTML=`
    <div class="dialog-header">
      <div>
        <h2 id="bulk-delete-player-dialog-title">Excluir jogadores selecionados</h2>
        <p>Revise os jogadores marcados abaixo. Essa ação é permanente e não pode ser desfeita.</p>
      </div>
      <button type="button" class="secondary dialog-close" aria-label="Fechar">×</button>
    </div>
    ${lockedItems.length?`<div class="bulk-delete-warn">${lockedItems.length} ${lockedItems.length===1?'jogador está vinculado':'jogadores estão vinculados'} a partidas cadastradas (escalação, gols ou técnico) e não ${lockedItems.length===1?'pode ser excluído':'podem ser excluídos'}.</div>`:''}
    <div class="bulk-section">
      <div class="bulk-section-head">
        <span>Jogadores para excluir (<span data-bulk-delete-count>${deletableCount}</span>${lockedItems.length?` de ${items.length}`:''})</span>
        ${deletableCount?`<label class="no-club-check"><input type="checkbox" data-bulk-delete-toggle-all checked><span>Todos</span></label>`:''}
      </div>
      <div class="no-club-list">
        ${items.map(({player:p,linkedCount})=>{
          const meta=`<strong>${esc(p.nome_popular)}</strong>${p.posicao?` · ${esc(p.posicao)}`:''} · ${esc(p.clube_id?name('clubes',p.clube_id):'Sem clube')}`;
          if(linkedCount>0){
            return `<label class="no-club-chip is-locked" title="Vinculado a ${linkedCount} ${linkedCount===1?'jogo':'jogos'}"><input type="checkbox" disabled><span>${meta}</span><span class="chip-badge">${linkedCount} ${linkedCount===1?'jogo':'jogos'}</span></label>`;
          }
          return `<label class="no-club-chip"><input type="checkbox" data-bulk-delete-id="${esc(p.id)}" checked><span>${meta}</span></label>`;
        }).join('')}
      </div>
    </div>
    <div class="dialog-message" role="alert" hidden></div>
    <div class="actions">
      <button type="button" class="danger" data-confirm-bulk-delete ${deletableCount?'':'disabled'}>Excluir ${deletableCount} ${deletableCount===1?'jogador':'jogadores'}</button>
      <button type="button" class="secondary" data-cancel-bulk-delete>Cancelar</button>
    </div>
  `;
  document.body.append(dialog);
  const confirmBtn=dialog.querySelector('[data-confirm-bulk-delete]');
  const cancelBtn=dialog.querySelector('[data-cancel-bulk-delete]');
  const closeBtn=dialog.querySelector('.dialog-close');
  const messageEl=dialog.querySelector('.dialog-message');
  const countEl=dialog.querySelector('[data-bulk-delete-count]');
  const toggleAll=dialog.querySelector('[data-bulk-delete-toggle-all]');
  const checks=[...dialog.querySelectorAll('[data-bulk-delete-id]')];
  let deleting=false, result=null;
  const message=(text,error=false)=>{messageEl.textContent=text;messageEl.hidden=!text;messageEl.classList.toggle('error',error)};
  const syncCount=()=>{
    const activeCount=checks.filter(c=>c.checked).length;
    countEl.textContent=String(activeCount);
    if(toggleAll){
      toggleAll.checked=checks.length>0&&activeCount===checks.length;
      toggleAll.indeterminate=activeCount>0&&activeCount<checks.length;
    }
    if(!deleting){
      confirmBtn.textContent=activeCount?`Excluir ${activeCount} ${activeCount===1?'jogador':'jogadores'}`:'Nenhum jogador para excluir';
      confirmBtn.disabled=activeCount===0;
    }
  };
  if(toggleAll){
    toggleAll.onchange=()=>{checks.forEach(c=>{c.checked=toggleAll.checked});syncCount()};
  }
  checks.forEach(c=>{c.onchange=syncCount});
  syncCount();
  const cancel=()=>{if(!deleting)dialog.close()};
  closeBtn.onclick=cancel;
  cancelBtn.onclick=cancel;
  dialog.addEventListener('cancel',e=>{if(deleting)e.preventDefault()});
  dialog.addEventListener('close',()=>{dialog.remove();if(result)onDeleted(result)},{once:true});
  confirmBtn.onclick=async()=>{
    if(deleting)return;
    const activeIds=checks.filter(c=>c.checked).map(c=>c.dataset.bulkDeleteId);
    if(!activeIds.length){
      message('Selecione ao menos um jogador para excluir.',true);
      return;
    }
    deleting=true;
    busy=true;
    confirmBtn.disabled=true;
    confirmBtn.textContent='Excluindo…';
    cancelBtn.disabled=true;
    closeBtn.disabled=true;
    checks.forEach(c=>{c.disabled=true});
    if(toggleAll)toggleAll.disabled=true;
    message('');
    try{
      const {removedIds,blockedIds}=await deleteIdsInDb('jogadores',activeIds);
      if(removedIds.length)applyLocalDelete('jogadores',removedIds);
      if(!removedIds.length){
        const msg=blockedIds.length
          ?'Nenhum dos jogadores selecionados pôde ser excluído porque possuem vínculos com partidas ou sem permissão de exclusão.'
          :'Nenhum jogador foi excluído.';
        message(msg,true);
        return;
      }
      result={deletedIds:removedIds,blockedIds,lockedCount:lockedItems.length};
      dialog.close();
    }catch(err){
      const msg=err.code==='23503'
        ?'Não foi possível excluir porque um ou mais jogadores possuem vínculos com partidas cadastradas.'
        :(err.message||'Não foi possível excluir os jogadores selecionados.');
      message(msg,true);
    }finally{
      deleting=false;
      busy=false;
      if(!result){
        cancelBtn.disabled=false;
        closeBtn.disabled=false;
        checks.forEach(c=>{c.disabled=false});
        if(toggleAll)toggleAll.disabled=false;
        syncCount();
      }
    }
  };
  dialog.showModal();
  cancelBtn.focus();
}
function remove(t,id){
  if(busy||document.querySelector('#delete-record-dialog'))return;
  const item=get(t,id);
  if(!item||item._pending)return;
  const info=describeRecordForDelete(t,item);
  const linkedCount=t==='jogadores'?(getPlayerLinkedGamesMap().get(id)?.size||0):0;
  const dialog=document.createElement('dialog');
  dialog.id='delete-record-dialog';
  dialog.setAttribute('aria-labelledby','delete-record-dialog-title');
  dialog.innerHTML=`
    <div class="dialog-header">
      <div>
        <h2 id="delete-record-dialog-title">${esc(info.title)}</h2>
        <p>${linkedCount?'Este jogador não pode ser excluído no momento.':'Tem certeza que deseja excluir este registro? Essa ação não pode ser desfeita.'}</p>
      </div>
      <button type="button" class="secondary dialog-close" aria-label="Fechar">×</button>
    </div>
    <div class="delete-target">
      <strong>${esc(info.label)}</strong>
      ${info.detail?`<span>${esc(info.detail)}</span>`:''}
    </div>
    ${linkedCount?`<div class="bulk-delete-warn">Este jogador está vinculado a ${linkedCount} ${linkedCount===1?'partida cadastrada':'partidas cadastradas'} (escalação, gols ou técnico) e não pode ser excluído.</div>`:''}
    <div class="dialog-message" role="alert" hidden></div>
    <div class="actions">
      ${linkedCount?'':`<button type="button" class="danger" data-confirm-delete>Excluir</button>`}
      <button type="button" class="secondary" data-cancel-delete>${linkedCount?'Fechar':'Cancelar'}</button>
    </div>
  `;
  document.body.append(dialog);
  const confirmBtn=dialog.querySelector('[data-confirm-delete]');
  const cancelBtn=dialog.querySelector('[data-cancel-delete]');
  const closeBtn=dialog.querySelector('.dialog-close');
  const messageEl=dialog.querySelector('.dialog-message');
  let deleting=false, deleted=false;
  const message=(text,error=false)=>{messageEl.textContent=text;messageEl.hidden=!text;messageEl.classList.toggle('error',error)};
  const cancel=()=>{if(!deleting)dialog.close()};
  closeBtn.onclick=cancel;
  cancelBtn.onclick=cancel;
  dialog.addEventListener('cancel',e=>{if(deleting)e.preventDefault()});
  dialog.addEventListener('close',()=>{
    dialog.remove();
    if(!deleted)return;
    const wasEditing=edit===id;
    if(wasEditing){edit=null;image=null}
    if(page==='cadastros'&&reg==='jogadores'&&t==='jogadores'&&!wasEditing&&activePlayersView?.onPlayersMutated){
      activePlayersView.onPlayersMutated();
    }else{
      render();
    }
    notify(t==='jogadores'?`Jogador "${info.label}" excluído.`:'Registro excluído.');
  },{once:true});
  if(confirmBtn){
    confirmBtn.onclick=async()=>{
      if(deleting)return;
      deleting=true;
      busy=true;
      confirmBtn.disabled=true;
      confirmBtn.textContent='Excluindo…';
      cancelBtn.disabled=true;
      closeBtn.disabled=true;
      message('');
      try{
        const {removedIds,blockedIds}=await deleteIdsInDb(t,[id]);
        if(!removedIds.length||blockedIds.length){
          message('Não foi possível excluir este registro. Verifique as permissões no banco de dados.',true);
          return;
        }
        applyLocalDelete(t,[id]);
        deleted=true;
        dialog.close();
      }catch(e){
        const msg=e.code==='23503'
          ?'Não foi possível excluir porque existem registros relacionados (ex.: partidas, escalações ou gols).'
          :('Não foi possível excluir. '+(e.message||'Tente novamente.'));
        message(msg,true);
      }finally{
        deleting=false;
        busy=false;
        if(!deleted){
          confirmBtn.disabled=false;
          confirmBtn.textContent='Excluir';
          cancelBtn.disabled=false;
          closeBtn.disabled=false;
        }
      }
    };
  }
  dialog.showModal();
  cancelBtn.focus();
}
function bindActions(p,t){p.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{edit=b.dataset.edit;image=get(t,edit)?.imagem??null;if(t==='jogos'){jogosView='form';returnToGameFormAfterEdit=false;editingBatchItemIndex=null}render();window.scrollTo({top:0,behavior:'smooth'})});p.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>remove(t,b.dataset.delete))}
const actions=x=>`<button type="button" class="secondary" data-edit="${esc(x.id)}">Editar</button> <button type="button" class="secondary" data-delete="${esc(x.id)}">Excluir</button>`;
function readCadastroPins(){try{const raw=JSON.parse(localStorage.getItem('pd-cadastro-pins:'+user?.id)||'{}');return {clubes:typeof raw.clubes==='string'?raw.clubes.trim():'',estadios:typeof raw.estadios==='string'?raw.estadios.trim():'',jogadores_clube:typeof raw.jogadores_clube==='string'&&get('clubes',raw.jogadores_clube)?raw.jogadores_clube:'',jogadores_posicao:typeof raw.jogadores_posicao==='string'&&PLAYER_POSITIONS.includes(raw.jogadores_posicao)?raw.jogadores_posicao:''}}catch{return {clubes:'',estadios:'',jogadores_clube:'',jogadores_posicao:''}}}
function storeCadastroPins(pins){localStorage.setItem('pd-cadastro-pins:'+user?.id,JSON.stringify(pins))}
function cadastros(){
  content.innerHTML='';
  tabs([['campeonatos','Campeonatos'],['clubes','Clubes'],['estadios','Estádios'],['jogadores','Jogadores']],reg,v=>{reg=v;edit=null;image=null;selectedPlayerIds.clear();lastSelectedPlayerId=null;render()});
  const player=reg==='jogadores', stadium=reg==='estadios';
  const canPinPais=!edit&&(reg==='clubes'||reg==='estadios');
  const canPinPlayer=!edit&&player;
  const pins=(canPinPais||canPinPlayer)?readCadastroPins():null;
  const x=get(reg,edit)||(canPinPais?{pais:pins[reg]}:canPinPlayer?{clube_id:pins.jogadores_clube,posicao:pins.jogadores_posicao}:{});
  const label=player?'Foto do jogador':stadium?'Foto do estádio':reg==='clubes'?'Escudo':'Logo';
  if(player){
    const clubs=options('clubes');
    const posMarkup=canPinPlayer?pinField(positionSelect(x.posicao),'posicao'):positionSelect(x.posicao);
    const clubMarkup=canPinPlayer?pinField(combo('Clube','clube_id',clubs,x.clube_id,false,'Digite para pesquisar'),'clube_id'):combo('Clube','clube_id',clubs,x.clube_id,false,'Digite para pesquisar');
    const p=panel(`<h2>${edit?'Editar jogador':'Novo jogador'}</h2><form>${quickPasteMarkup({multi:!edit})}<div class="formgrid">${field('Nome popular','nome_popular',x.nome_popular)}${field('Nome completo','nome_completo',x.nome_completo,'text','',false)}${posMarkup}${field('Data de nascimento','data_nascimento',x.data_nascimento,'date','',false)}${field('Nacionalidade','nacionalidade',x.nacionalidade,'text','',false)}${field('Valor de mercado (€)','valor_mercado',x.valor_mercado==null?'':fmt(x.valor_mercado),'text','inputmode="numeric" autocomplete="off" placeholder="20.000.000" pattern="[0-9.]+"',false)}${clubMarkup}${shirtNumberField(x.numero_camisa)}</div><p>${label}</p><div class="paste" tabindex="0" role="group" aria-label="Cole a imagem"></div><div class="actions"><button type="submit">Salvar</button><button type="button" class="secondary" data-clear-image>Remover imagem</button>${edit?'<button type="button" class="secondary" data-cancel>Cancelar</button>':''}</div></form>`);
    const form=p.querySelector('form'), valueInput=form.elements.namedItem('valor_mercado'), posSelect=form.elements.namedItem('posicao');
    valueInput.addEventListener('input',()=>formatMarketValueInput(valueInput));
    let quickPaste=null;
    let manualImageTouched=false;
    const pasteCtrl=bindPaste(p,undefined,notify,{asPlayerSticker:true,onManualChange:()=>{manualImageTouched=true;quickPaste?.cancelAutoPhoto?.()}});
    if(edit&&!hasImageLoaded('jogadores',edit)){
      const editTarget=edit;
      pasteCtrl.setLoading(true);
      ensureImagesLoaded('jogadores',[editTarget]).then(()=>{
        if(!form.isConnected||edit!==editTarget||manualImageTouched)return;
        image=imageCache.get(`jogadores:${editTarget}`)??null;
        pasteCtrl.set(image);
      });
    }
    const clubCombo=bindCombo(p,'clube_id',()=>options('clubes'),()=>{},false,{includeAll:false,autoSelectOnBlur:true});
    quickPaste=bindQuickPlayerPaste(form,{multi:!edit,isPosPinned:()=>Boolean(canPinPlayer&&pins.jogadores_posicao),getPinnedPos:()=>canPinPlayer?(pins.jogadores_posicao||''):'',onClearImage:()=>pasteCtrl.clear(),onSetImage:v=>pasteCtrl.set(v),onLoadingImage:f=>pasteCtrl.setLoading(f),onFailedPhoto:(u,retry)=>pasteCtrl.setFailed(u,retry),hasImage:()=>Boolean(image),onAutoSave:payload=>saveNewPlayerInstant(payload,{auto:true})});
    if(canPinPlayer){
      const clubBtn=p.querySelector('[data-pin="clube_id"]');
      const refreshClubPin=()=>{
        const fixed=Boolean(pins.jogadores_clube);
        clubCombo.input.readOnly=fixed;
        if(fixed)clubCombo.input.tabIndex=-1;else clubCombo.input.removeAttribute('tabindex');
        clubBtn.setAttribute('aria-pressed',String(fixed));
        clubBtn.textContent=fixed?'Fixado · soltar':'Fixar';
        clubBtn.title=fixed?'Desafixar para alterar o clube':'Manter o clube nos próximos jogadores';
        if(fixed)p.querySelector('[data-key="clube_id"] .combo-options').hidden=true;
      };
      clubBtn.onclick=()=>{
        if(pins.jogadores_clube){pins.jogadores_clube=''}
        else{
          const value=clubCombo.hidden.value;
          if(!value){notify('Selecione um clube antes de fixar.',true);return}
          pins.jogadores_clube=value;
        }
        try{storeCadastroPins(pins)}catch(e){notify('Não foi possível guardar a fixação neste navegador.',true)}
        refreshClubPin();
      };
      refreshClubPin();

      const posBtn=p.querySelector('[data-pin="posicao"]');
      const refreshPosPin=()=>{
        const fixed=Boolean(pins.jogadores_posicao);
        posSelect.disabled=fixed;
        if(fixed)posSelect.tabIndex=-1;else posSelect.removeAttribute('tabindex');
        posBtn.setAttribute('aria-pressed',String(fixed));
        posBtn.textContent=fixed?'Fixado · soltar':'Fixar';
        posBtn.title=fixed?'Desafixar para alterar a posição':'Manter a posição nos próximos jogadores';
      };
      posBtn.onclick=()=>{
        if(pins.jogadores_posicao){pins.jogadores_posicao=''}
        else{
          const value=posSelect.value;
          if(!value){notify('Selecione uma posição antes de fixar.',true);return}
          pins.jogadores_posicao=value;
        }
        try{storeCadastroPins(pins)}catch(e){notify('Não foi possível guardar a fixação neste navegador.',true)}
        refreshPosPin();
      };
      refreshPosPin();
    }
    if(pendingFormRestore){
      const restored=pendingFormRestore;
      pendingFormRestore=null;
      form.elements.namedItem('nome_popular').value=restored.nome_popular||'';
      form.elements.namedItem('nome_completo').value=restored.nome_completo||'';
      if(!(canPinPlayer&&pins.jogadores_posicao))posSelect.value=restored.posicao||'';
      form.elements.namedItem('data_nascimento').value=restored.data_nascimento||'';
      form.elements.namedItem('nacionalidade').value=restored.nacionalidade||'';
      valueInput.value=restored.valor_mercado==null?'':fmt(restored.valor_mercado);
      form.elements.namedItem('numero_camisa').value=restored.numero_camisa??'';
      if(!(canPinPlayer&&pins.jogadores_clube)){
        const restoredClub=clubs.find(c=>c.id===restored.clube_id);
        if(restoredClub)clubCombo.choose(restoredClub,false);
        else clubCombo.clear(false);
      }
      quickPaste?.syncProgress();
      form.querySelector('button[type="submit"]')?.focus();
    }else if(!edit&&playerQueue?.items?.length){
      const prefix=playerQueueSavedPrefix;
      playerQueueSavedPrefix='';
      quickPaste?.loadCurrentQueueItem({prefix});
    }
    p.querySelector('[data-cancel]')?.addEventListener('click',()=>{edit=null;image=null;render()});
    form.onsubmit=e=>{
      e.preventDefault();
      const f=Object.fromEntries(new FormData(e.target));
      const valorDigits=String(f.valor_mercado??'').replace(/\./g,'');
      const valorNum=valorDigits===''?null:Number(valorDigits);
      const shirtRaw=String(f.numero_camisa??'').trim();
      const shirtNum=shirtRaw===''?null:Number(shirtRaw);
      const posicao=(canPinPlayer&&pins.jogadores_posicao)?pins.jogadores_posicao:f.posicao;
      const clubeId=f.clube_id||null;
      const payload={nome_popular:f.nome_popular.trim(),nome_completo:f.nome_completo.trim()||null,posicao,data_nascimento:f.data_nascimento||null,nacionalidade:f.nacionalidade.trim()||null,valor_mercado:valorNum,clube_id:clubeId,numero_camisa:shirtNum};
      if(!edit||manualImageTouched||hasImageLoaded('jogadores',edit))payload.imagem=image;
      if(!payload.nome_popular||!PLAYER_POSITIONS.includes(payload.posicao))return notify('Preencha nome popular e posição.',true);
      if(valorNum!==null&&(!Number.isInteger(valorNum)||valorNum<0))return notify('Informe um valor de mercado válido em euros.',true);
      if(!clubeId||!get('clubes',clubeId)){clubCombo.input.focus();return notify('Selecione um clube cadastrado.',true)}
      if(shirtNum!==null&&(!Number.isInteger(shirtNum)||shirtNum<1||shirtNum>999))return notify('Informe um número de camisa válido.',true);
      const dup=findDuplicatePlayerInClub(payload,edit);
      if(dup)return notify(`O jogador "${dup.nome_completo}" (${date(dup.data_nascimento)}) já está cadastrado no clube ${name('clubes',payload.clube_id)}.`,true);
      const dupKey=findDuplicateLineupKeyInClub(payload,edit);
      if(dupKey)return notify(`Já existe "${dupKey.nome_popular}"${dupKey.numero_camisa!=null?` (#${dupKey.numero_camisa})`:''} cadastrado no clube ${name('clubes',payload.clube_id)}.`,true);
      save('jogadores',payload);
    };
    const noClubSlot=document.createElement('div');
    content.append(noClubSlot);
    const renderNoClubPanel=()=>{
      const orphans=data.jogadores
        .filter(j=>!j.clube_id&&!j._pending)
        .sort((a,b)=>(Date.parse(b.created_at||'')||0)-(Date.parse(a.created_at||'')||0));
      if(!orphans.length){noClubSlot.innerHTML='';return}
      noClubSlot.innerHTML=`<div class="panel no-club-panel"><div class="no-club-head"><div><h2>Jogadores sem clube (${orphans.length})</h2><p>Selecione o clube e os jogadores para vincular de uma só vez.</p></div><div class="no-club-controls"><div class="no-club-combo">${combo('Clube','bulk_assign_club',clubs,'',false,'Digite para pesquisar')}</div><button type="button" data-bulk-assign>Atribuir clube (<span data-selected-count>${orphans.length}</span>)</button></div></div><div class="no-club-toolbar"><label class="no-club-check"><input type="checkbox" data-toggle-all checked><span>Selecionar todos</span></label></div><div class="no-club-list">${orphans.map(j=>`<label class="no-club-chip"><input type="checkbox" data-orphan-id="${esc(j.id)}" checked><span><strong>${esc(j.nome_popular)}</strong>${j.posicao?` · ${esc(j.posicao)}`:''}${j.numero_camisa!=null?` #${esc(j.numero_camisa)}`:''}</span></label>`).join('')}</div></div>`;
      const box=noClubSlot.querySelector('.no-club-panel');
      const bulkClubCombo=bindCombo(box,'bulk_assign_club',()=>options('clubes'),()=>{},false,{includeAll:false,autoSelectOnBlur:true});
      const toggleAll=box.querySelector('[data-toggle-all]');
      const checks=[...box.querySelectorAll('[data-orphan-id]')];
      const countEl=box.querySelector('[data-selected-count]');
      const assignBtn=box.querySelector('[data-bulk-assign]');
      const syncCount=()=>{
        const n=checks.filter(c=>c.checked).length;
        countEl.textContent=String(n);
        assignBtn.disabled=n===0;
        toggleAll.checked=n===checks.length;
        toggleAll.indeterminate=n>0&&n<checks.length;
      };
      toggleAll.onchange=()=>{checks.forEach(c=>{c.checked=toggleAll.checked});syncCount()};
      checks.forEach(c=>{c.onchange=syncCount});
      assignBtn.onclick=async()=>{
        const clubId=bulkClubCombo.hidden.value;
        if(!clubId||!get('clubes',clubId)){notify('Selecione o clube para atribuir aos jogadores.',true);bulkClubCombo.input.focus();return}
        const selectedIds=checks.filter(c=>c.checked).map(c=>c.dataset.orphanId);
        if(!selectedIds.length)return;
        const validIds=[], skippedDups=[];
        const seenLineupKeys=new Set();
        for(const id of selectedIds){
          const pl=get('jogadores',id);
          if(!pl)continue;
          const popKey=normalizeExactPopularName(pl.nome_popular);
          const shirtVal=normalizeShirtVal(pl.numero_camisa);
          const lineupKey=pl.posicao==='Técnico'?(popKey?`coach|${popKey}`:''):(popKey&&shirtVal?`player|${shirtVal}|${popKey}`:'');
          const dup=findDuplicatePlayerInClub({nome_completo:pl.nome_completo,data_nascimento:pl.data_nascimento,clube_id:clubId},pl.id);
          const dupKey=findDuplicateLineupKeyInClub({nome_popular:pl.nome_popular,numero_camisa:pl.numero_camisa,posicao:pl.posicao,clube_id:clubId},pl.id);
          if(dup||dupKey||(lineupKey&&seenLineupKeys.has(lineupKey)))skippedDups.push(pl.nome_popular);
          else{if(lineupKey)seenLineupKeys.add(lineupKey);validIds.push(id)}
        }
        if(!validIds.length){
          notify(`Todos os jogadores selecionados já estão cadastrados no clube ${name('clubes',clubId)}.`,true);
          return;
        }
        assignBtn.disabled=true;
        assignBtn.textContent='Atualizando…';
        try{
          const {data:updated,error}=await db.from('jogadores').update({clube_id:clubId}).in('id',validIds).select('*');
          if(error)throw error;
          const byId=new Map((updated||[]).map(r=>[r.id,r]));
          data.jogadores=data.jogadores.map(p=>byId.get(p.id)||p);
      scheduleCachePersist(['jogadores']);
          renderNoClubPanel();
          renderPlayersTable();
          const clubLabel=name('clubes',clubId);
          const dupNote=skippedDups.length?` (${skippedDups.length} ignorado(s) por já existirem no clube: ${skippedDups.join(', ')})`:'';
          notify(`${validIds.length} ${validIds.length===1?'jogador vinculado':'jogadores vinculados'} ao clube ${clubLabel}.${dupNote}`,Boolean(skippedDups.length));
        }catch(err){
          assignBtn.disabled=false;
          assignBtn.innerHTML=`Atribuir clube (<span data-selected-count>${selectedIds.length}</span>)`;
          notify(err.message||'Não foi possível atualizar o clube dos jogadores.',true);
        }
      };
    };
    renderNoClubPanel();
    if(playerClubFilter&&!clubs.some(c=>c.id===playerClubFilter))playerClubFilter='';
    const filterBar=document.createElement('div');
    filterBar.className='filters';
    filterBar.innerHTML=combo('Filtrar por clube','player_filter_club',clubs,playerClubFilter,true)+'<button type="button" class="secondary" id="clear-player-filter">Limpar filtro</button>';
    content.append(filterBar);
    const bulkBarSlot=document.createElement('div');
    bulkBarSlot.className='bulk-bar';
    bulkBarSlot.setAttribute('role','region');
    bulkBarSlot.setAttribute('aria-label','Ações em massa para jogadores');
    bulkBarSlot.hidden=true;
    content.append(bulkBarSlot);
    const pruneSelectedPlayers=()=>{
      const validSet=new Set(data.jogadores.filter(j=>!j._pending).map(j=>j.id));
      for(const id of [...selectedPlayerIds]){
        if(!validSet.has(id))selectedPlayerIds.delete(id);
      }
      if(lastSelectedPlayerId&&!validSet.has(lastSelectedPlayerId))lastSelectedPlayerId=null;
    };
    const handleBulkSaved=res=>{
      selectedPlayerIds.clear();
      lastSelectedPlayerId=null;
      const changes=[];
      if(res.updatePayload.posicao)changes.push(`Posição: ${res.updatePayload.posicao}`);
      if(res.updatePayload.clube_id)changes.push(`Clube: ${name('clubes',res.updatePayload.clube_id)}`);
      const dupNote=res.skippedDups.length?` (${res.skippedDups.length} ignorado(s) por já existirem no clube: ${res.skippedDups.join(', ')})`:'';
      const msg=`${res.updatedCount} ${res.updatedCount===1?'jogador atualizado':'jogadores atualizados'} (${changes.join(' · ')}).${dupNote}`;
      if(edit&&res.updatedIds.includes(edit)){
        edit=null;image=null;
        render();
      }else{
        renderNoClubPanel();
        renderPlayersTable();
      }
      notify(msg,Boolean(res.skippedDups.length));
    };
    const handleBulkDeleted=res=>{
      selectedPlayerIds.clear();
      lastSelectedPlayerId=null;
      const count=res.deletedIds.length;
      const skippedCount=(res.blockedIds?.length||0)+(res.lockedCount||0);
      const skipNote=skippedCount?` (${skippedCount} ${skippedCount===1?'mantido por estar vinculado':'mantidos por estarem vinculados'} a partidas)`:'';
      const msg=`${count} ${count===1?'jogador excluído':'jogadores excluídos'}.${skipNote}`;
      if(edit&&res.deletedIds.includes(edit)){
        edit=null;image=null;
        render();
      }else{
        renderNoClubPanel();
        renderPlayersTable();
      }
      notify(msg,Boolean(skippedCount));
    };
    const renderBulkBar=(visibleSelectableIds=[])=>{
      const totalSelected=selectedPlayerIds.size;
      if(!totalSelected){
        bulkBarSlot.hidden=true;
        bulkBarSlot.innerHTML='';
        return;
      }
      const visibleSet=new Set(visibleSelectableIds);
      const hiddenCount=[...selectedPlayerIds].filter(id=>!visibleSet.has(id)).length;
      bulkBarSlot.hidden=false;
      bulkBarSlot.innerHTML=`<div class="bulk-bar-info"><strong>${totalSelected} ${totalSelected===1?'jogador selecionado':'jogadores selecionados'}</strong>${hiddenCount?`<span class="bulk-bar-sub">(${hiddenCount} fora do filtro atual)</span>`:''}</div><div class="bulk-bar-actions"><button type="button" data-open-bulk-edit>Editar em massa</button><button type="button" class="danger" data-open-bulk-delete>Excluir selecionados</button><button type="button" class="secondary" data-clear-bulk-selection>Limpar seleção</button></div>`;
      bulkBarSlot.querySelector('[data-open-bulk-edit]').onclick=()=>openBulkPlayerEditDialog(selectedPlayerIds,handleBulkSaved);
      bulkBarSlot.querySelector('[data-open-bulk-delete]').onclick=()=>openBulkPlayerDeleteDialog(selectedPlayerIds,handleBulkDeleted);
      bulkBarSlot.querySelector('[data-clear-bulk-selection]').onclick=()=>{
        selectedPlayerIds.clear();
        lastSelectedPlayerId=null;
        const tp=content.querySelector('#players-table');
        if(tp){
          tp.querySelectorAll('[data-select-player]').forEach(chk=>{chk.checked=false;chk.closest('tr')?.classList.remove('is-selected')});
          const headChk=tp.querySelector('[data-select-all-players]');
          if(headChk){headChk.checked=false;headChk.indeterminate=false}
        }
        renderBulkBar(visibleSelectableIds);
      };
    };
    const playerCols=[
      {key:'select',label:'',sortable:false,className:'col-select',headerHtml:'<label class="table-check" title="Selecionar todos os jogadores visíveis"><input type="checkbox" data-select-all-players aria-label="Selecionar todos os jogadores visíveis"></label>'},
      {key:'nome_popular',label:'Nome popular',type:'string',defaultDir:'asc',className:'col-left'},
      {key:'posicao',label:'Posição',type:'string',defaultDir:'asc'},
      {key:'data_nascimento',label:'Nascimento',type:'string',defaultDir:'asc'},
      {key:'nacionalidade',label:'Nacionalidade',type:'string',defaultDir:'asc'},
      {key:'valor_mercado',label:'Valor de mercado (€)',type:'number',defaultDir:'desc'},
      {key:'clube',label:'Clube',type:'string',defaultDir:'asc'},
      {key:'numero_camisa',label:'Camisa',type:'number',defaultDir:'asc'},
      {key:'created_at',label:'Cadastrado em',type:'number',defaultDir:'desc'},
      {key:'acoes',label:'Ações',sortable:false}
    ];
    const renderPlayersTable=()=>{
      pruneSelectedPlayers();
      const prev=content.querySelector('#players-table');
      const filteredPlayers=data.jogadores.filter(j=>!playerClubFilter||j.clube_id===playerClubFilter);
      const rows=filteredPlayers.map(j=>{
        const clubLabel=j.clube_id?name('clubes',j.clube_id):'';
        const createdTs=j.created_at?Date.parse(j.created_at):null;
        const selectable=!j._pending;
        const selected=selectable&&selectedPlayerIds.has(j.id);
        return {
          id:j.id,
          selectable,
          className:selected?'is-selected':'',
          values:{
            nome_popular:j.nome_popular||'',
            posicao:j.posicao||'',
            data_nascimento:j.data_nascimento||'',
            nacionalidade:j.nacionalidade||'',
            valor_mercado:j.valor_mercado!=null?Number(j.valor_mercado):null,
            clube:clubLabel,
            numero_camisa:j.numero_camisa!=null?Number(j.numero_camisa):null,
            created_at:Number.isFinite(createdTs)?createdTs:null
          },
          cells:[
            selectable
              ? `<label class="table-check"><input type="checkbox" data-select-player="${esc(j.id)}" ${selected?'checked':''} aria-label="Selecionar ${esc(j.nome_popular)}"></label>`
              : '<label class="table-check"><input type="checkbox" disabled aria-label="Aguardando salvamento"></label>',
            lazyImg(j,'jogadores')+esc(j.nome_popular),
            esc(j.posicao||'—'),
            date(j.data_nascimento),
            esc(j.nacionalidade||'—'),
            j.valor_mercado!=null?'€ '+fmt(j.valor_mercado):'—',
            esc(clubLabel||'—'),
            j.numero_camisa!=null?fmt(j.numero_camisa):'—',
            esc(dateTime(j.created_at)),
            j._pending?'<span class="saving-pill">Salvando…</span>':actions(j)
          ]
        };
      });
      const {panel:tp,sorted,pageInfo}=sortableTable({
        id:'players-table',
        columns:playerCols,
        rows,
        sort:playerSort,
        onSort:next=>{playerSort=next;playerPage=1;renderPlayersTable()},
        pagination:{
          currentPage:playerPage,
          pageSize:PLAYER_PAGE_SIZE,
          itemLabel:'jogadores',
          ariaLabel:'Paginação de jogadores',
          onPageChange:next=>{playerPage=next;renderPlayersTable()}
        }
      });
      if(pageInfo)playerPage=pageInfo.current;
      if(prev)prev.replaceWith(tp);
      bindActions(tp,'jogadores');
      const visibleSlice=pageInfo?sorted.slice(pageInfo.start,pageInfo.end):sorted;
      ensureImagesLoaded('jogadores',visibleSlice.map(r=>r.id));
      const orderedSelectableIds=visibleSlice.filter(r=>r.selectable).map(r=>r.id);
      const headChk=tp.querySelector('[data-select-all-players]');
      const rowChks=[...tp.querySelectorAll('[data-select-player]')];
      const syncSelectionUI=()=>{
        const selectedVisible=orderedSelectableIds.filter(id=>selectedPlayerIds.has(id)).length;
        if(headChk){
          headChk.disabled=orderedSelectableIds.length===0;
          headChk.checked=orderedSelectableIds.length>0&&selectedVisible===orderedSelectableIds.length;
          headChk.indeterminate=selectedVisible>0&&selectedVisible<orderedSelectableIds.length;
        }
        rowChks.forEach(chk=>{
          const isSel=selectedPlayerIds.has(chk.dataset.selectPlayer);
          chk.checked=isSel;
          chk.closest('tr')?.classList.toggle('is-selected',isSel);
        });
        renderBulkBar(orderedSelectableIds);
      };
      if(headChk){
        headChk.onchange=()=>{
          if(headChk.checked)orderedSelectableIds.forEach(id=>selectedPlayerIds.add(id));
          else orderedSelectableIds.forEach(id=>selectedPlayerIds.delete(id));
          syncSelectionUI();
        };
      }
      rowChks.forEach(chk=>{
        chk.onclick=e=>{
          const id=chk.dataset.selectPlayer;
          const targetState=chk.checked;
          if(e.shiftKey&&lastSelectedPlayerId&&orderedSelectableIds.includes(lastSelectedPlayerId)){
            const startIdx=orderedSelectableIds.indexOf(lastSelectedPlayerId);
            const endIdx=orderedSelectableIds.indexOf(id);
            if(startIdx!==-1&&endIdx!==-1){
              const [lo,hi]=startIdx<endIdx?[startIdx,endIdx]:[endIdx,startIdx];
              for(let i=lo;i<=hi;i++){
                if(targetState)selectedPlayerIds.add(orderedSelectableIds[i]);
                else selectedPlayerIds.delete(orderedSelectableIds[i]);
              }
            }
          }else{
            if(targetState)selectedPlayerIds.add(id);
            else selectedPlayerIds.delete(id);
          }
          lastSelectedPlayerId=id;
          syncSelectionUI();
        };
      });
      syncSelectionUI();
    };
    const clearPlayerFormFields=()=>{
      pasteCtrl.clear();
      form._waitPosToPhoto=false;
      for(const key of PLAYER_PASTE_FIELDS){
        const el=form.elements.namedItem(key);
        if(!el)continue;
        el.classList.remove('field-missing');
        if(key==='posicao'&&canPinPlayer&&pins.jogadores_posicao)continue;
        el.value='';
      }
      if(!(canPinPlayer&&pins.jogadores_clube))clubCombo.clear(false);
    };
    let refreshTableScheduled=false;
    const scheduleRefreshTable=()=>{
      if(refreshTableScheduled)return;
      refreshTableScheduled=true;
      requestAnimationFrame(()=>{
        refreshTableScheduled=false;
        if(page==='cadastros'&&reg==='jogadores'&&content.querySelector('#players-table'))renderPlayersTable();
      });
    };
    activePlayersView={
      refreshTable:scheduleRefreshTable,
      onPlayersMutated:()=>{
        if(page==='cadastros'&&reg==='jogadores'&&content.querySelector('#players-table')){
          renderNoClubPanel();
          renderPlayersTable();
        }
      },
      syncProgress:()=>{if(page==='cadastros'&&reg==='jogadores'&&!edit&&form.isConnected)quickPaste?.syncProgress()},
      loadNextInPlace:(prefix,{auto=false}={})=>{
        if(!form.isConnected)return;
        pasteCtrl.clear();
        if(!(canPinPlayer&&pins.jogadores_clube))clubCombo.clear(false);
        if(auto){
          setTimeout(()=>{if(form.isConnected)quickPaste?.loadCurrentQueueItem({prefix,autoSave:true})},0);
        }else{
          quickPaste?.loadCurrentQueueItem({prefix,autoSave:true});
        }
      },
      finishBatchInPlace:(totalDone,autoDone=0)=>{
        if(!form.isConnected)return;
        clearPlayerFormFields();
        quickPaste?.syncProgress();
        const autoSummary=autoDone===totalDone?' automaticamente':autoDone>0?` (${autoDone} automaticamente)`:'';
        notify(`Lote concluído! Todos os ${totalDone} ${totalDone===1?'jogador foi salvo':'jogadores foram salvos'}${autoSummary}.`);
        (form.querySelector('[data-quick-paste]')||form.elements.namedItem('nome_popular'))?.focus();
      },
      resetFormInPlace:()=>{
        if(!form.isConnected)return;
        clearPlayerFormFields();
        notify('Jogador salvo!');
        (form.querySelector('[data-quick-paste]')||form.elements.namedItem('nome_popular'))?.focus();
      }
    };
    const filterClubCombo=bindCombo(filterBar,'player_filter_club',clubs,v=>{playerClubFilter=v;playerPage=1;renderPlayersTable()},true);
    filterBar.querySelector('#clear-player-filter').onclick=()=>{playerClubFilter='';playerPage=1;filterClubCombo.clear(false);renderPlayersTable()};
    renderPlayersTable();
    return;
  }
  const camp=reg==='campeonatos';
  const stadiumInitialClubIds=stadium?stadiumClubIds(x):[];
  const paisMarkup=canPinPais?pinField(field('País','pais',x.pais),'pais'):field('País','pais',x.pais);
  const initialCampFormat=camp?normalizeCampFormat(x.formato):'pontos_corridos';
  const initialSeasonFormat=camp?(edit?campSeasonFormat(x):''):'';
  const initialLineupMode=camp?(edit?campLineupMode(x):''):'';
  const campFormatMarkup=camp?`
    <div class="camp-format-section">
      <div class="camp-format-head">
        <span class="camp-format-title">Formato da temporada</span>
        <small>Informe se a temporada é no formato europeu (2026/2027) ou latino (2026).</small>
      </div>
      <div class="camp-format-checks">
        ${CAMP_SEASON_FORMATS.map(opt=>`<label class="camp-format-check"><input type="radio" name="camp_formato_temporada" value="${esc(opt.value)}" ${initialSeasonFormat===opt.value?'checked':''}><span>${esc(opt.label)}</span></label>`).join('')}
      </div>
    </div>
    <div class="camp-format-section">
      <div class="camp-format-head">
        <span class="camp-format-title">Busca de escalações</span>
        <small>Defina se o campeonato deve buscar as escalações de todos os times ou somente dos clubes que possuírem elenco cadastrado.</small>
      </div>
      <div class="camp-format-checks">
        ${CAMP_LINEUP_MODES.map(opt=>`<label class="camp-format-check"><input type="radio" name="camp_escalacao_modo" value="${esc(opt.value)}" ${initialLineupMode===opt.value?'checked':''}><span>${esc(opt.label)}</span></label>`).join('')}
      </div>
      <p class="camp-rule-note" data-camp-lineup-note ${initialLineupMode==='com_elenco'?'':'hidden'}>Clubes sem elenco cadastrado não terão escalação buscada nem exigida. Se o clube não tiver cadastro, será preenchido apenas o nome encontrado e o estádio virá direto sem buscar cadastro; para clubes sem elenco cadastrado, o estádio informado também será aceito pelo nome caso não tenha cadastro.</p>
    </div>
    <div class="camp-format-section">
      <div class="camp-format-head">
        <span class="camp-format-title">Tipo do campeonato</span>
        <small>Selecione apenas uma opção.</small>
      </div>
      <div class="camp-format-checks">
        ${CAMP_FORMATS.map(opt=>`<label class="camp-format-check"><input type="checkbox" name="camp_formato" value="${esc(opt.value)}" ${initialCampFormat===opt.value?'checked':''}><span>${esc(opt.label)}</span></label>`).join('')}
      </div>
    </div>
    <div class="camp-phases-panel" data-camp-phases ${campSupportsPhases(initialCampFormat)?'':'hidden'}>
      <div class="camp-phases-head">
        <div>
          <h3>Fases do campeonato por temporada <small class="muted-tag">(opcional)</small></h3>
          <p>Opcionalmente, cadastre as fases na ordem em que acontecem e informe a partir de qual temporada cada regra é válida. Uma nova regra passa a valer daquela temporada em diante, mantendo a regra anterior para trás.</p>
        </div>
      </div>
      <div class="phase-rules-list" data-phase-rules-list></div>
      <div class="phase-rule-editor" data-phase-editor>
        <h4 data-rule-editor-title>Nova regra de fases</h4>
        <div class="phase-editor-top">
          <label>Válida a partir da temporada<input type="text" data-rule-season autocomplete="off" placeholder="Ex.: 2014/2015 ou 2024"></label>
          <label>Adicionar fase (na ordem)<div class="phase-add-row"><input type="text" data-phase-input autocomplete="off" placeholder="Ex.: Fase de Grupos, Oitavas, Semifinal, Final"><button type="button" class="secondary" data-add-phase>+ Adicionar fase</button></div></label>
        </div>
        <div class="phase-draft-list" data-phase-draft-list></div>
        <div class="phase-editor-error" data-phase-error role="alert" hidden></div>
        <div class="actions">
          <button type="button" class="secondary" data-commit-rule>Adicionar regra</button>
          <button type="button" class="secondary" data-cancel-rule hidden>Cancelar edição da regra</button>
        </div>
      </div>
    </div>
    <div class="camp-tiebreakers-panel">
      <div class="camp-format-head">
        <span class="camp-format-title">Critérios de desempate <small class="muted-tag">(opcional)</small></span>
        <small>Cole no formato <code>ordem;criterio</code> (um por linha). Usado na ordem exata em caso de empate em pontos.</small>
      </div>
      <textarea name="criterios_desempate_raw" rows="6" data-tiebreakers-input autocomplete="off" placeholder="ordem;criterio&#10;1;Maior número de vitórias&#10;2;Maior saldo de gols&#10;3;Maior número de gols marcados&#10;4;Confronto direto (somente em empate entre dois clubes)&#10;5;Menor número de cartões vermelhos recebidos&#10;6;Menor número de cartões amarelos recebidos&#10;7;Sorteio público realizado pela CBF">${esc(formatTiebreakersText(normalizeCampTiebreakers(x)))}</textarea>
      <div class="phase-editor-error" data-tiebreakers-error role="alert" hidden></div>
      <div class="tiebreakers-preview" data-tiebreakers-preview hidden></div>
    </div>
  `:'';
  const p=panel(`<h2>${edit?'Editar':'Novo cadastro'}</h2><form><div class="formgrid">${field('Nome','nome',x.nome)}${paisMarkup}${stadium?field('Capacidade','capacidade',x.capacidade,'number','min="1" step="1"')+stadiumClubsField('stadium_club_pick'):''}</div>${campFormatMarkup}<p>${label}</p><div class="paste" tabindex="0" role="group" aria-label="Cole a imagem"></div><div class="actions"><button type="submit">Salvar</button><button type="button" class="secondary" data-clear-image>Remover imagem</button>${edit?'<button type="button" class="secondary" data-cancel>Cancelar</button>':''}</div></form>`);
  const form=p.querySelector('form'), paisInput=form.elements.namedItem('pais');
  let manualEntityImageTouched=false;
  const entityPasteCtrl=bindPaste(p,undefined,notify,{onManualChange:()=>{manualEntityImageTouched=true},asLogoSticker:!stadium});
  if(stadium&&edit&&!hasImageLoaded('estadios',edit)){
    const editTarget=edit;
    entityPasteCtrl.setLoading(true);
    ensureImagesLoaded('estadios',[editTarget]).then(()=>{
      if(!form.isConnected||edit!==editTarget||manualEntityImageTouched)return;
      image=imageCache.get(`estadios:${editTarget}`)??null;
      entityPasteCtrl.set(image);
    });
  }
  const stadiumPicker=stadium?bindStadiumClubsPicker(p,paisInput,stadiumInitialClubIds,'stadium_club_pick'):null;
  let campFormatCtrl=null;
  if(camp){
    let selectedFormat=initialCampFormat;
    let selectedSeasonFormat=initialSeasonFormat;
    let selectedLineupMode=initialLineupMode;
    let ruleSeq=0;
    let phaseRules=edit
      ?championshipPhaseRules(edit).map(r=>({
        localId:`rule-${++ruleSeq}`,
        temporada_inicio:canonicalSeasonKey(r.temporada_inicio),
        temporada_inicio_ano:Number(r.temporada_inicio_ano)||seasonStartYear(r.temporada_inicio),
        fases:[...(r.fases||[])]
      }))
      :[];
    let editingRuleId=null;
    let draftPhases=[];
    const seasonFormatRadios=[...p.querySelectorAll('input[name="camp_formato_temporada"]')];
    const lineupModeRadios=[...p.querySelectorAll('input[name="camp_escalacao_modo"]')];
    const lineupNoteEl=p.querySelector('[data-camp-lineup-note]');
    const formatChecks=[...p.querySelectorAll('input[name="camp_formato"]')];
    const phasesPanel=p.querySelector('[data-camp-phases]');
    const rulesListEl=p.querySelector('[data-phase-rules-list]');
    const editorTitleEl=p.querySelector('[data-rule-editor-title]');
    const seasonInput=p.querySelector('[data-rule-season]');
    const phaseInput=p.querySelector('[data-phase-input]');
    const addPhaseBtn=p.querySelector('[data-add-phase]');
    const draftListEl=p.querySelector('[data-phase-draft-list]');
    const phaseErrorEl=p.querySelector('[data-phase-error]');
    const commitRuleBtn=p.querySelector('[data-commit-rule]');
    const cancelRuleBtn=p.querySelector('[data-cancel-rule]');

    const setPhaseError=msg=>{
      phaseErrorEl.textContent=msg||'';
      phaseErrorEl.hidden=!msg;
    };
    const updateSeasonPlaceholder=()=>{
      const split=selectedSeasonFormat
        ?selectedSeasonFormat==='europeu'
        :(!paisInput.value.trim()||!isCalendarYearCountry(paisInput.value));
      seasonInput.placeholder=split?'Ex.: 2026/2027 ou 2025/2026':'Ex.: 2026 ou 2025';
    };
    seasonFormatRadios.forEach(r=>{
      r.onchange=()=>{
        if(r.checked)selectedSeasonFormat=r.value;
        updateSeasonPlaceholder();
      };
    });
    lineupModeRadios.forEach(r=>{
      r.onchange=()=>{
        if(r.checked)selectedLineupMode=r.value;
        if(lineupNoteEl)lineupNoteEl.hidden=selectedLineupMode!=='com_elenco';
      };
    });
    paisInput.addEventListener('input',updateSeasonPlaceholder);
    updateSeasonPlaceholder();

    const sortPhaseRules=()=>{
      phaseRules.sort((a,b)=>a.temporada_inicio_ano-b.temporada_inicio_ano);
    };
    const renderDraftPhases=()=>{
      if(!draftPhases.length){
        draftListEl.innerHTML='<span class="phase-empty-hint">Nenhuma fase adicionada nesta regra ainda. Adicione as fases na ordem em que ocorrem.</span>';
        return;
      }
      draftListEl.innerHTML=draftPhases.map((ph,idx)=>`
        <div class="phase-draft-item">
          <span class="phase-order-num">${idx+1}ª</span>
          <span class="phase-order-name">${esc(ph)}</span>
          <div class="phase-order-btns">
            <button type="button" class="secondary" data-move-up="${idx}" ${idx===0?'disabled':''} title="Mover para cima" aria-label="Mover ${esc(ph)} para cima">↑</button>
            <button type="button" class="secondary" data-move-down="${idx}" ${idx===draftPhases.length-1?'disabled':''} title="Mover para baixo" aria-label="Mover ${esc(ph)} para baixo">↓</button>
            <button type="button" class="secondary" data-remove-phase="${idx}" title="Remover fase" aria-label="Remover ${esc(ph)}">×</button>
          </div>
        </div>
      `).join('');
      draftListEl.querySelectorAll('[data-move-up]').forEach(b=>b.onclick=()=>{
        const i=Number(b.dataset.moveUp);
        if(i>0){[draftPhases[i-1],draftPhases[i]]=[draftPhases[i],draftPhases[i-1]];renderDraftPhases()}
      });
      draftListEl.querySelectorAll('[data-move-down]').forEach(b=>b.onclick=()=>{
        const i=Number(b.dataset.moveDown);
        if(i<draftPhases.length-1){[draftPhases[i+1],draftPhases[i]]=[draftPhases[i],draftPhases[i+1]];renderDraftPhases()}
      });
      draftListEl.querySelectorAll('[data-remove-phase]').forEach(b=>b.onclick=()=>{
        const i=Number(b.dataset.removePhase);
        draftPhases.splice(i,1);
        renderDraftPhases();
      });
    };
    const resetRuleEditor=()=>{
      editingRuleId=null;
      seasonInput.value='';
      phaseInput.value='';
      draftPhases=[];
      editorTitleEl.textContent='Nova regra de fases';
      commitRuleBtn.textContent='Adicionar regra';
      cancelRuleBtn.hidden=true;
      setPhaseError('');
      renderDraftPhases();
    };
    const renderRulesList=()=>{
      sortPhaseRules();
      if(!phaseRules.length){
        rulesListEl.innerHTML='<div class="phase-empty-hint">Nenhuma regra cadastrada (opcional). Se quiser ordenar as fases automaticamente, cadastre uma regra abaixo.</div>';
        return;
      }
      rulesListEl.innerHTML=phaseRules.map((r,idx)=>`
        <div class="phase-rule-card ${editingRuleId===r.localId?'is-editing':''}">
          <div class="phase-rule-head">
            <div class="phase-rule-meta">
              <strong>Temporada ${esc(r.temporada_inicio)}</strong>
              <span class="phase-range-badge">${esc(formatPhaseRuleRange(phaseRules,idx))}</span>
            </div>
            <div class="phase-rule-actions">
              <button type="button" class="secondary" data-edit-rule="${esc(r.localId)}">Editar</button>
              <button type="button" class="secondary" data-del-rule="${esc(r.localId)}">Remover</button>
            </div>
          </div>
          <ol class="phase-steps">${r.fases.map(ph=>`<li>${esc(ph)}</li>`).join('')}</ol>
        </div>
      `).join('');
      rulesListEl.querySelectorAll('[data-edit-rule]').forEach(b=>b.onclick=()=>{
        const target=phaseRules.find(r=>r.localId===b.dataset.editRule);
        if(!target)return;
        editingRuleId=target.localId;
        seasonInput.value=target.temporada_inicio;
        phaseInput.value='';
        draftPhases=[...target.fases];
        editorTitleEl.textContent=`Editando regra (${target.temporada_inicio})`;
        commitRuleBtn.textContent='Atualizar regra';
        cancelRuleBtn.hidden=false;
        setPhaseError('');
        renderDraftPhases();
        renderRulesList();
        seasonInput.focus();
      });
      rulesListEl.querySelectorAll('[data-del-rule]').forEach(b=>b.onclick=()=>{
        const id=b.dataset.delRule;
        phaseRules=phaseRules.filter(r=>r.localId!==id);
        if(editingRuleId===id)resetRuleEditor();
        renderRulesList();
      });
    };
    const addDraftPhase=()=>{
      const val=phaseInput.value.trim();
      if(!val)return false;
      if(draftPhases.some(ph=>roundKey(ph)===roundKey(val))){
        setPhaseError(`A fase "${val}" já foi adicionada nesta regra.`);
        return false;
      }
      draftPhases.push(val);
      phaseInput.value='';
      setPhaseError('');
      renderDraftPhases();
      phaseInput.focus();
      return true;
    };
    addPhaseBtn.onclick=addDraftPhase;
    phaseInput.addEventListener('keydown',e=>{
      if(e.key==='Enter'){e.preventDefault();addDraftPhase()}
    });
    const commitDraftRule=()=>{
      if(phaseInput.value.trim()){
        const ok=addDraftPhase();
        if(!ok)return false;
      }
      const parsed=parseSeasonInput(seasonInput.value);
      if(!parsed.ok){
        setPhaseError(parsed.error);
        seasonInput.focus();
        return false;
      }
      const conflict=phaseRules.find(r=>r.localId!==editingRuleId&&r.temporada_inicio_ano===parsed.startYear);
      if(conflict){
        setPhaseError(`Já existe uma regra cadastrada para a temporada ${conflict.temporada_inicio}. Não é permitido cadastrar duas regras para a mesma temporada.`);
        seasonInput.focus();
        return false;
      }
      if(!draftPhases.length){
        setPhaseError('Adicione ao menos uma fase na ordem em que acontecem.');
        phaseInput.focus();
        return false;
      }
      if(editingRuleId){
        phaseRules=phaseRules.map(r=>r.localId===editingRuleId?{...r,temporada_inicio:parsed.key,temporada_inicio_ano:parsed.startYear,fases:[...draftPhases]}:r);
      }else{
        phaseRules.push({localId:`rule-${++ruleSeq}`,temporada_inicio:parsed.key,temporada_inicio_ano:parsed.startYear,fases:[...draftPhases]});
      }
      resetRuleEditor();
      renderRulesList();
      return true;
    };
    commitRuleBtn.onclick=commitDraftRule;
    cancelRuleBtn.onclick=()=>{resetRuleEditor();renderRulesList()};
    formatChecks.forEach(cb=>{
      cb.onchange=()=>{
        if(!cb.checked){
          cb.checked=true;
          return;
        }
        formatChecks.forEach(other=>{if(other!==cb)other.checked=false});
        selectedFormat=cb.value;
        phasesPanel.hidden=!campSupportsPhases(selectedFormat);
        setPhaseError('');
      };
    });
    const tiebreakersInput=p.querySelector('[data-tiebreakers-input]');
    const tiebreakersErrEl=p.querySelector('[data-tiebreakers-error]');
    const tiebreakersPreviewEl=p.querySelector('[data-tiebreakers-preview]');
    const refreshTiebreakersPreview=()=>{
      const parsed=parseTiebreakersText(tiebreakersInput.value);
      if(!parsed.ok){
        tiebreakersErrEl.textContent=parsed.error;
        tiebreakersErrEl.hidden=false;
        tiebreakersPreviewEl.hidden=true;
        tiebreakersPreviewEl.innerHTML='';
        return parsed;
      }
      tiebreakersErrEl.textContent='';
      tiebreakersErrEl.hidden=true;
      if(!parsed.rules.length){
        tiebreakersPreviewEl.hidden=true;
        tiebreakersPreviewEl.innerHTML='';
        return parsed;
      }
      tiebreakersPreviewEl.hidden=false;
      tiebreakersPreviewEl.innerHTML=`<ol class="tiebreakers-list">${parsed.rules.map(r=>`<li><span class="tb-order">${r.ordem}º</span><span class="tb-label">${esc(r.criterio)}</span><span class="tb-tag ${r.supported?'is-auto':'is-manual'}">${r.supported?'Automático':'Informativo'}</span></li>`).join('')}</ol>`;
      return parsed;
    };
    tiebreakersInput.addEventListener('input',refreshTiebreakersPreview);
    refreshTiebreakersPreview();
    renderDraftPhases();
    renderRulesList();
    campFormatCtrl={
      getFormat:()=>selectedFormat,
      getSeasonFormat:()=>selectedSeasonFormat,
      getLineupMode:()=>selectedLineupMode,
      validateAndGetRules:()=>{
        if(!campSupportsPhases(selectedFormat))return {ok:true,rules:[]};
        const hasDraft=Boolean(seasonInput.value.trim()||phaseInput.value.trim()||draftPhases.length);
        if(hasDraft&&!commitDraftRule())return {ok:false};
        sortPhaseRules();
        return {ok:true,rules:phaseRules};
      },
      validateAndGetTiebreakers:()=>refreshTiebreakersPreview()
    };
  }
  if(canPinPais){
    const button=p.querySelector('[data-pin="pais"]'), input=paisInput;
    const refresh=()=>{
      const fixed=Boolean(pins[reg]);
      input.readOnly=fixed;
      if(fixed)input.tabIndex=-1;else input.removeAttribute('tabindex');
      button.setAttribute('aria-pressed',String(fixed));
      button.textContent=fixed?'Fixado · soltar':'Fixar';
      button.title=fixed?'Desafixar para alterar o país':'Manter o país nos próximos cadastros';
    };
    button.onclick=()=>{
      if(pins[reg]){pins[reg]=''}
      else{
        const value=input.value.trim();
        if(!value){notify('Informe o país antes de fixar.',true);return}
        pins[reg]=value;
        input.value=value;
      }
      try{storeCadastroPins(pins)}catch(e){notify('Não foi possível guardar a fixação neste navegador.',true)}
      refresh();
    };
    refresh();
  }
  p.querySelector('[data-cancel]')?.addEventListener('click',()=>{edit=null;image=null;render()});
  form.onsubmit=e=>{
    e.preventDefault();
    const f=Object.fromEntries(new FormData(e.target));
    f.nome=f.nome.trim();
    f.pais=f.pais.trim();
    if(!f.nome||!f.pais)return notify('Preencha nome e país.',true);
    if(stadium){
      const clubIds=stadiumPicker.getIds();
      if(!clubIds.length){stadiumPicker.input.focus();return notify('Adicione ao menos um clube mandante cadastrado.',true)}
      const validIds=new Set(stadiumClubOptions(f.pais).map(c=>c.id));
      if(clubIds.some(id=>!validIds.has(id)))return notify('Todos os clubes selecionados precisam pertencer ao país informado.',true);
      const cap=Number(f.capacidade);
      if(!Number.isInteger(cap)||cap<1)return notify('Informe uma capacidade válida.',true);
      const stadiumPayload={nome:f.nome,pais:f.pais,clube_id:clubIds[0],capacidade:cap};
      if(!edit||manualEntityImageTouched||hasImageLoaded('estadios',edit))stadiumPayload.imagem=image;
      return save('estadios',stadiumPayload,{clubIds});
    }
    if(camp){
      const formatoTemporada=campFormatCtrl.getSeasonFormat();
      if(!formatoTemporada)return notify('Selecione o formato da temporada: Europeu (2026/2027) ou Latino (2026).',true);
      const escalacaoModo=campFormatCtrl.getLineupMode();
      if(!escalacaoModo)return notify('Selecione se o campeonato deve buscar escalações de todos os times ou somente dos clubes com elenco cadastrado.',true);
      const formato=campFormatCtrl.getFormat();
      const res=campFormatCtrl.validateAndGetRules();
      if(!res.ok)return notify('Revise as regras de fases do campeonato antes de salvar.',true);
      const tbRes=campFormatCtrl.validateAndGetTiebreakers();
      if(!tbRes.ok)return notify(tbRes.error,true);
      const criterios_desempate=tbRes.rules.length?tbRes.rules.map(({ordem,criterio})=>({ordem,criterio})):null;
      return save('campeonatos',{nome:f.nome,pais:f.pais,formato,formato_temporada:formatoTemporada,escalacao_modo:escalacaoModo,criterios_desempate,imagem:image},{phaseRules:res.rules});
    }
    save(reg,{nome:f.nome,pais:f.pais,imagem:image});
  };
  const rows=data[reg].slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')).map(x=>[(stadium?lazyImg(x,'estadios'):img(x))+esc(x.nome),esc(x.pais),...(camp?[`<span class="format-pill">${esc(campSeasonFormatLabel(x))}</span>`,`<span class="format-pill ${campOnlySquadLineups(x)?'is-com_elenco':''}">${esc(campLineupModeLabel(x))}</span>`,`<span class="format-pill is-${esc(normalizeCampFormat(x.formato))}">${esc(campFormatLabel(x))}</span>`]:[]),...(stadium?[esc(stadiumClubsLabel(x)),fmt(x.capacidade)]:[]),(stadium&&outdatedGames(x).length?`<button type="button" data-sync-capacity="${esc(x.id)}">Atualizar jogos (${fmt(outdatedGames(x).length)})</button> `:'')+actions(x)]);
  const list=table(['Nome','País',...(camp?['Temporada','Escalações','Formato']:[]),...(stadium?['Clubes mandantes','Capacidade']:[]),'Ações'],rows);
  bindActions(list,reg);
  if(stadium)ensureImagesLoaded('estadios',data.estadios.map(s=>s.id));
  list.querySelectorAll('[data-sync-capacity]').forEach(b=>b.onclick=()=>syncStadiumCapacity(b.dataset.syncCapacity));
}
function campFormatLabel(camp){
  const fmtKey=normalizeCampFormat(camp?.formato);
  const found=CAMP_FORMATS.find(f=>f.value===fmtKey)||CAMP_FORMATS[1];
  if(campSupportsPhases(fmtKey)){
    const count=championshipPhaseRules(camp?.id).length;
    return count?`${found.label} (${count} ${count===1?'regra':'regras'})`:found.label;
  }
  return found.label;
}
function isCalendarYearCountry(pais){
  return CALENDAR_YEAR_COUNTRIES.includes(normalizeText(pais));
}
function parseSeasonInput(raw){
  const s=String(raw??'').trim();
  if(!s)return {ok:false,error:'Informe a temporada (ex.: 2014/2015 ou 2024).'};
  let m=s.match(/^(\d{4})\s*\/\s*(\d{4})$/);
  if(m){
    const y1=Number(m[1]), y2=Number(m[2]);
    if(y1<1850||y1>2200)return {ok:false,error:'Ano da temporada fora do intervalo permitido.'};
    if(y2!==y1+1)return {ok:false,error:`Temporada inválida "${s}": o segundo ano deve ser ${y1+1}.`};
    return {ok:true,key:`${y1}/${y2}`,startYear:y1,isSplit:true};
  }
  m=s.match(/^(\d{4})\s*\/\s*(\d{2})$/);
  if(m){
    const y1=Number(m[1]), y2Short=Number(m[2]);
    if(y1<1850||y1>2200)return {ok:false,error:'Ano da temporada fora do intervalo permitido.'};
    if(y2Short!==(y1+1)%100)return {ok:false,error:`Temporada inválida "${s}": o segundo ano deve terminar em ${String((y1+1)%100).padStart(2,'0')}.`};
    return {ok:true,key:`${y1}/${y1+1}`,startYear:y1,isSplit:true};
  }
  m=s.match(/^(\d{4})$/);
  if(m){
    const y1=Number(m[1]);
    if(y1<1850||y1>2200)return {ok:false,error:'Ano da temporada fora do intervalo permitido.'};
    return {ok:true,key:String(y1),startYear:y1,isSplit:false};
  }
  return {ok:false,error:`Formato de temporada inválido "${s}". Use AAAA/AAAA (ex.: 2014/2015) ou AAAA (ex.: 2024).`};
}
function canonicalSeasonKey(raw){
  const parsed=parseSeasonInput(raw);
  return parsed.ok?parsed.key:String(raw??'').trim();
}
function seasonStartYear(raw,campOrPais=''){
  const s=String(raw??'').trim();
  if(!s)return null;
  if(/^\d{4}-\d{2}-\d{2}/.test(s)){
    const computed=seasonOf(s,campOrPais);
    return parseSeasonInput(computed).startYear??null;
  }
  const parsed=parseSeasonInput(s);
  return parsed.ok?parsed.startYear:null;
}
function formatSeasonForYear(startYear,isSplit){
  return isSplit?`${startYear}/${startYear+1}`:String(startYear);
}
function currentSeasonForCountry(campOrPais=''){
  return canonicalSeasonKey(seasonOf(todayIso(),campOrPais));
}
function defaultSeasonForCamp(campId){
  const camp=get('campeonatos',campId);
  const existingGames=(data.jogos||[]).filter(j=>j.campeonato_id===campId);
  const existingFutures=(data.jogos_futuros||[]).filter(j=>j.campeonato_id===campId);
  const candidates=[
    ...existingGames.map(j=>canonicalSeasonKey(gameSeason(j))),
    ...existingFutures.map(j=>canonicalSeasonKey(j.temporada))
  ].filter(Boolean);
  if(candidates.length){
    candidates.sort((a,b)=>(seasonStartYear(b)||0)-(seasonStartYear(a)||0)||b.localeCompare(a,'pt-BR'));
    return candidates[0];
  }
  return currentSeasonForCountry(camp||camp?.pais||'');
}
function championshipPhaseRules(campId){
  if(!campId)return [];
  return (data.campeonato_fases||[])
    .filter(r=>r.campeonato_id===campId)
    .slice()
    .sort((a,b)=>(Number(a.temporada_inicio_ano)||seasonStartYear(a.temporada_inicio)||0)-(Number(b.temporada_inicio_ano)||seasonStartYear(b.temporada_inicio)||0));
}
function getChampionshipPhaseRule(campId,seasonOrDate=''){
  const camp=get('campeonatos',campId);
  if(!camp||!campSupportsPhases(camp))return null;
  const rules=championshipPhaseRules(campId);
  if(!rules.length)return null;
  const targetYear=seasonOrDate?seasonStartYear(seasonOrDate,camp):null;
  if(targetYear===null)return rules[rules.length-1];
  let matched=null;
  for(const r of rules){
    const ry=Number(r.temporada_inicio_ano)||seasonStartYear(r.temporada_inicio)||0;
    if(ry<=targetYear)matched=r;
    else break;
  }
  return matched||rules[0];
}
function formatPhaseRuleRange(rules,index){
  const rule=rules[index];
  if(!rule)return '';
  const startLabel=canonicalSeasonKey(rule.temporada_inicio);
  if(index===rules.length-1){
    return rules.length===1?`Válida a partir de ${startLabel} (e anteriores)`:`A partir de ${startLabel} em diante`;
  }
  const next=rules[index+1];
  const nextParsed=parseSeasonInput(next.temporada_inicio);
  const endYear=(Number(next.temporada_inicio_ano)||nextParsed.startYear||0)-1;
  const isSplit=parseSeasonInput(rule.temporada_inicio).isSplit||nextParsed.isSplit;
  const endLabel=formatSeasonForYear(endYear,isSplit);
  return index===0?`Até ${endLabel} (definida a partir de ${startLabel})`:`De ${startLabel} até ${endLabel}`;
}
async function syncChampionshipPhaseRulesInDb(campId,rules,wasEdit){
  const normalized=rules.map(r=>{
    const parsed=parseSeasonInput(r.temporada_inicio);
    return {
      campeonato_id:campId,
      temporada_inicio:parsed.ok?parsed.key:String(r.temporada_inicio).trim(),
      temporada_inicio_ano:parsed.ok?parsed.startYear:Number(r.temporada_inicio_ano),
      fases:(r.fases||[]).map(f=>String(f).trim()).filter(Boolean)
    };
  });
  const prevRows=(data.campeonato_fases||[]).filter(r=>r.campeonato_id===campId);
  if(wasEdit&&prevRows.length){
    const delRes=await db.from('campeonato_fases').delete().eq('campeonato_id',campId);
    if(delRes.error){
      if(isMissingTableError(delRes.error))throw new Error('Execute o arquivo migration_jogos_futuros_fases.sql no SQL Editor do Supabase para salvar regras de fases.');
      throw delRes.error;
    }
  }
  if(!normalized.length){
    data.campeonato_fases=(data.campeonato_fases||[]).filter(r=>r.campeonato_id!==campId);
    return;
  }
  const insRes=await db.from('campeonato_fases').insert(normalized).select('*');
  if(insRes.error){
    if(wasEdit&&prevRows.length){
      try{
        await db.from('campeonato_fases').insert(prevRows.map(({campeonato_id,temporada_inicio,temporada_inicio_ano,fases})=>({campeonato_id,temporada_inicio,temporada_inicio_ano,fases})));
      }catch{}
    }
    if(isMissingTableError(insRes.error))throw new Error('Execute o arquivo migration_jogos_futuros_fases.sql no SQL Editor do Supabase para salvar regras de fases.');
    throw insRes.error;
  }
  const saved=insRes.data||normalized;
  data.campeonato_fases=[...(data.campeonato_fases||[]).filter(r=>r.campeonato_id!==campId),...saved];
}
// Ordem sugerida das fases em texto; nomes fora da lista entram depois delas (alfabéticos) e antes dos números.
const ROUND_PHASE_ORDER=['fase 1','fase 2','fase 3','fase 4','fase 5','playoff','1/32','oitavas de final','quartas de final','semifinal','final'];
function roundKey(rodada){const key=normalizeText(rodada);return /^\d+$/.test(key)?String(Number(key)):key}
function buildRoundRanker(campId='',season=''){
  const camp=campId?get('campeonatos',campId):null;
  const rule=campId?getChampionshipPhaseRule(campId,season):null;
  const customMap=new Map();
  if(rule?.fases?.length){
    rule.fases.forEach((ph,i)=>{
      const k=roundKey(ph);
      if(k&&!customMap.has(k))customMap.set(k,i);
    });
  }
  const phaseMode=campSupportsPhases(camp);
  const phaseTierRank=key=>{
    const mNum=key.match(/^(\d+)$/)||key.match(/^fase\s+(\d+)$/)||key.match(/^(\d+)\s*[aªoº.]?\s*(?:fase|eliminatoria)\b/);
    if(mNum)return [0,Number(mNum[1])];
    if(key==='fase de grupos'||key==='grupos')return [1,0];
    const mGrp=key.match(/^(?:grupo\s+)?([a-z])$/);
    if(mGrp)return [1,1+mGrp[1].charCodeAt(0)];
    if(/^play[\s-]*offs?$/.test(key))return [2,0];
    if(key==='1/32'||key==='32 avos')return [3,0];
    if(key==='1/16'||key==='16 avos')return [3,1];
    if(key==='oitavas de final'||key==='oitavas'||key==='of'||key==='1/8')return [3,2];
    if(key==='quartas de final'||key==='quartas'||key==='qf'||key==='1/4')return [3,3];
    if(key==='semifinal'||key==='semifinais'||key==='semi-final'||key==='sf'||key==='1/2')return [3,4];
    if(key==='terceiro lugar'||key==='3o lugar'||key==='3 lugar')return [3,5];
    if(key==='final')return [3,6];
    return null;
  };
  return key=>{
    if(phaseMode){
      const pt=phaseTierRank(key);
      if(pt)return pt;
      if(customMap.has(key))return [1,customMap.get(key)];
      return [2,50];
    }
    if(customMap.has(key))return [-1,customMap.get(key)];
    if(/^\d+$/.test(key))return [2,Number(key)];
    if(ROUND_PHASE_ORDER.includes(key))return [0,ROUND_PHASE_ORDER.indexOf(key)];
    return [1,0];
  };
}
function compareRoundsForCamp(aLabel,bLabel,campId='',season=''){
  const rank=buildRoundRanker(campId,season);
  const aKey=roundKey(aLabel), bKey=roundKey(bLabel);
  const x=rank(aKey), y=rank(bKey);
  return x[0]-y[0]||x[1]-y[1]||String(aLabel).localeCompare(String(bLabel),'pt-BR',{numeric:true});
}
function roundOptions(games,campId='',season=''){
  const found=new Map();
  for(const j of games){const key=roundKey(j.rodada);if(key&&!found.has(key))found.set(key,String(j.rodada).trim())}
  let effectiveCampId=campId;
  if(!effectiveCampId&&games.length){
    const campIds=new Set(games.map(j=>j.campeonato_id).filter(Boolean));
    if(campIds.size===1)effectiveCampId=[...campIds][0];
  }
  let effectiveSeason=season;
  if(!effectiveSeason&&effectiveCampId&&games.length){
    const campObj=get('campeonatos',effectiveCampId);
    const latest=games.reduce((a,b)=>{
      const aY=a.data?seasonStartYear(a.data,campObj):seasonStartYear(a.temporada);
      const bY=b.data?seasonStartYear(b.data,campObj):seasonStartYear(b.temporada);
      return (bY||0)>(aY||0)?b:a;
    });
    effectiveSeason=latest.data?gameSeason(latest):(latest.temporada||'');
  }
  const rank=buildRoundRanker(effectiveCampId,effectiveSeason);
  return [...found].map(([key,label])=>({key,label})).sort((a,b)=>{const x=rank(a.key),y=rank(b.key);return x[0]-y[0]||x[1]-y[1]||a.label.localeCompare(b.label,'pt-BR',{numeric:true})});
}
function gamesWithLineupSet(){
  const counts=new Map();
  for(const r of data.jogo_jogadores){
    if(r.tipo!=='titular')continue;
    let c=counts.get(r.jogo_id);
    if(!c){c={casa:0,fora:0};counts.set(r.jogo_id,c)}
    if(r.lado==='casa')c.casa++;
    else if(r.lado==='fora')c.fora++;
  }
  const filled=new Set();
  for(const g of data.jogos||[]){
    const c=counts.get(g.id)||{casa:0,fora:0};
    const needCasa=sideRequiresLineup(g.campeonato_id,g.casa_id);
    const needFora=sideRequiresLineup(g.campeonato_id,g.fora_id);
    if(campOnlySquadLineups(g.campeonato_id)){
      if((!needCasa||c.casa>=11)&&(!needFora||c.fora>=11)&&(!g.adiado||c.casa>=11||c.fora>=11))filled.add(g.id);
    }else if((!needCasa||c.casa>=11)&&(!needFora||c.fora>=11)&&(needCasa||needFora)){
      filled.add(g.id);
    }
  }
  return filled;
}
function isGamePostponed(j,filledSet=null){
  if(!j||!j.adiado)return false;
  const filled=filledSet||gamesWithLineupSet();
  return !filled.has(j.id);
}
function realizedGames(filledSet=null){
  const filled=filledSet||gamesWithLineupSet();
  return (data.jogos||[]).filter(j=>!isGamePostponed(j,filled));
}
function postponedItems(filledSet=null){
  const filled=filledSet||gamesWithLineupSet();
  const fromFutures=(data.jogos_futuros||[])
    .filter(j=>Boolean(j.adiado))
    .map(j=>({
      source:'jogos_futuros',
      id:j.id,
      campeonato_id:j.campeonato_id,
      temporada:canonicalSeasonKey(j.temporada),
      rodada:j.rodada,
      casa_id:j.casa_id,
      fora_id:j.fora_id,
      casa_nome:j.casa_nome||'',
      fora_nome:j.fora_nome||'',
      data:'',
      data_estimada:j.data_estimada?String(j.data_estimada).slice(0,10):'',
      record:j
    }));
  const fromGames=(data.jogos||[])
    .filter(j=>isGamePostponed(j,filled))
    .map(j=>({
      source:'jogos',
      id:j.id,
      campeonato_id:j.campeonato_id,
      temporada:canonicalSeasonKey(gameSeason(j)),
      rodada:j.rodada,
      casa_id:j.casa_id,
      fora_id:j.fora_id,
      casa_nome:j.casa_nome||'',
      fora_nome:j.fora_nome||'',
      data:j.data||'',
      data_estimada:j.data_estimada?String(j.data_estimada).slice(0,10):'',
      record:j
    }));
  return [...fromFutures,...fromGames];
}
function findDuplicateMatchup({campeonato_id,temporada,rodada='',casa_id=null,casa_nome='',fora_id=null,fora_nome='',excludeJogoId=null,excludeFutureId=null}){
  const targetCasaKey=gameSideKey({casa_id,casa_nome},'casa');
  const targetForaKey=gameSideKey({fora_id,fora_nome},'fora');
  if(!campeonato_id||!temporada||!targetCasaKey||!targetForaKey)return null;
  const camp=get('campeonatos',campeonato_id);
  const isMisto=camp?.formato==='misto';
  const targetSeason=canonicalSeasonKey(temporada);
  const targetRound=roundKey(rodada);
  for(const j of data.jogos||[]){
    if(j.id===excludeJogoId)continue;
    if(j.campeonato_id!==campeonato_id)continue;
    if(canonicalSeasonKey(gameSeason(j))!==targetSeason)continue;
    if(gameSideKey(j,'casa')!==targetCasaKey||gameSideKey(j,'fora')!==targetForaKey)continue;
    if(isMisto&&targetRound&&roundKey(j.rodada)!==targetRound)continue;
    const where=isGamePostponed(j)?'Jogos Adiados':'Jogos Realizados';
    return {source:'jogos',where,rodada:j.rodada,record:j};
  }
  for(const jf of data.jogos_futuros||[]){
    if(jf.id===excludeFutureId)continue;
    if(jf.campeonato_id!==campeonato_id)continue;
    if(canonicalSeasonKey(jf.temporada)!==targetSeason)continue;
    if(gameSideKey(jf,'casa')!==targetCasaKey||gameSideKey(jf,'fora')!==targetForaKey)continue;
    if(isMisto&&targetRound&&roundKey(jf.rodada)!==targetRound)continue;
    const where=jf.adiado?'Jogos Adiados':'Jogos Futuros';
    return {source:'jogos_futuros',where,rodada:jf.rodada,record:jf};
  }
  return null;
}
function parseFutureGamesPaste(raw){
  const lines=String(raw??'').replace(/\r\n?/g,'\n').split('\n');
  const rows=[];
  const invalidLines=[];
  for(let idx=0;idx<lines.length;idx++){
    const line=lines[idx].trim();
    if(!line)continue;
    let parts=[];
    if(line.includes('\t')){
      parts=line.split(/\t+/).map(s=>s.trim()).filter(Boolean);
    }else if(/\s{2,}/.test(line)){
      parts=line.split(/\s{2,}/).map(s=>s.trim()).filter(Boolean);
    }else if(line.includes(';')){
      parts=line.split(';').map(s=>s.trim()).filter(Boolean);
    }else if(line.includes('|')){
      parts=line.split('|').map(s=>s.trim()).filter(Boolean);
    }else{
      parts=line.split(/\s+/).map(s=>s.trim()).filter(Boolean);
    }
    if(parts.length>=3){
      const [col0,col1,col2]=parts;
      const h0=normalizeText(col0), h1=normalizeText(col1), h2=normalizeText(col2);
      if(/^(rodada|fase|round|jornada)$/.test(h0)&&/^(casa|mandante|home|time casa|clube casa)$/.test(h1)&&/^(fora|visitante|away|time fora|clube fora)$/.test(h2)){
        continue;
      }
    }
    if(parts.length!==3){
      invalidLines.push({lineNumber:idx+1,raw:line});
      continue;
    }
    rows.push({
      lineNumber:idx+1,
      rodada:parts[0].trim(),
      casaRaw:parts[1].trim(),
      foraRaw:parts[2].trim()
    });
  }
  return {rows,invalidLines};
}
function matchFutureClub(rawName,clubOptions,camp=null){
  return matchClubByPastedName(rawName,clubOptions,{camp});
}
function resolveLastLineupRound(filledSet=null){
  if(filter.camp&&campSupportsPhases(get('campeonatos',filter.camp)))return '';
  const filled=filledSet||gamesWithLineupSet();
  const withLineup=realizedGames(filled).filter(j=>
    filled.has(j.id)
    &&(!filter.camp||j.campeonato_id===filter.camp)
    &&(!filter.year||j.data.startsWith(filter.year))
    &&(!filter.club||j.casa_id===filter.club||j.fora_id===filter.club)
  );
  if(!withLineup.length)return '';
  if(filter.camp){
    let maxStart=-Infinity;
    for(const j of withLineup){
      const sy=seasonStartYear(gameSeason(j));
      if(sy!==null&&sy>maxStart)maxStart=sy;
    }
    const seasonGames=maxStart>-Infinity
      ?withLineup.filter(j=>seasonStartYear(gameSeason(j))===maxStart)
      :withLineup;
    const latestSeason=seasonGames.length?gameSeason(seasonGames[0]):'';
    const rounds=roundOptions(seasonGames,filter.camp,latestSeason);
    return rounds.length?rounds[rounds.length-1].key:'';
  }
  const latestGame=withLineup.reduce((a,b)=>(b.data>a.data||(b.data===a.data&&b.id>a.id))?b:a);
  const latestSeasonKey=canonicalSeasonKey(gameSeason(latestGame));
  const sameSeasonGames=withLineup.filter(j=>canonicalSeasonKey(gameSeason(j))===latestSeasonKey);
  const rounds=roundOptions(sameSeasonGames.length?sameSeasonGames:withLineup);
  return rounds.length?rounds[rounds.length-1].key:'';
}
async function toggleGamePostponed(source,id,nextAdiado){
  if(busy)return;
  const tableName=source==='jogos_futuros'?'jogos_futuros':'jogos';
  const item=get(tableName,id);
  if(!item||item._pending)return;
  if(tableName==='jogos'&&nextAdiado&&gamesWithLineupSet().has(id)){
    notify('Jogos que já possuem escalação informada são realizados e não podem ser marcados como adiados.',true);
    return;
  }
  busy=true;
  try{
    const {data:row,error}=await db.from(tableName).update({adiado:Boolean(nextAdiado)}).eq('id',id).select('*').single();
    if(error)throw error;
    data[tableName]=data[tableName].map(r=>r.id===id?(row||{...r,adiado:Boolean(nextAdiado)}):r);
    scheduleCachePersist([tableName]);
    render();
    notify(nextAdiado?'Jogo movido para Jogos Adiados.':'Jogo removido de Jogos Adiados e retornado para sua rodada.');
  }catch(e){
    const msg=(isMissingTableError(e)||isMissingColumnError(e))
      ?'Execute o arquivo migration_jogos_futuros_fases.sql no SQL Editor do Supabase para marcar jogos como adiados.'
      :(e.message||'Não foi possível atualizar o status do jogo.');
    notify(msg,true);
    render();
  }finally{busy=false}
}
async function updatePostponedEstimatedDate(source,id,nextDateRaw){
  if(busy)return;
  const tableName=source==='jogos_futuros'?'jogos_futuros':'jogos';
  const item=get(tableName,id);
  if(!item||item._pending)return;
  const cleaned=String(nextDateRaw||'').trim();
  if(cleaned){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(cleaned))return;
    const yr=Number(cleaned.slice(0,4));
    if(yr<1900||yr>2100)return;
  }
  const nextVal=cleaned||null;
  const currentVal=item.data_estimada?String(item.data_estimada).slice(0,10):null;
  if(nextVal===currentVal)return;
  busy=true;
  try{
    const {data:row,error}=await db.from(tableName).update({data_estimada:nextVal}).eq('id',id).select('*').single();
    if(error)throw error;
    data[tableName]=data[tableName].map(r=>r.id===id?(row||{...r,data_estimada:nextVal}):r);
    scheduleCachePersist([tableName]);
    render();
    if(nextVal){
      const passed=nextVal<todayIso();
      notify(passed
        ? `Data estimada salva (${date(nextVal)}). Como o dia já passou, o jogo apareceu nas notificações como pendente.`
        : `Data estimada salva (${date(nextVal)}). Se não for preenchido após essa data, o site exibirá uma notificação.`);
    }else{
      notify('Data estimada removida.');
    }
  }catch(e){
    const msg=(isMissingColumnError(e)||isMissingTableError(e))
      ?'Coluna data_estimada indisponível no banco de dados.'
      :(e.message||'Não foi possível salvar a data estimada.');
    notify(msg,true);
    render();
  }finally{busy=false}
}
function filtered(){
  const filled=gamesWithLineupSet();
  const active=realizedGames(filled);
  const lineupMode=filter.lineup||'with';
  const applyLineup=page==='jogos'&&lineupMode!=='all';
  const attendanceMode=filter.attendance||'all';
  const applyAttendance=page==='jogos'&&attendanceMode!=='all';
  return active.filter(j=>(page!=='jogos'||!filter.round||roundKey(j.rodada)===filter.round)&&(!applyLineup||(lineupMode==='with'?filled.has(j.id):!filled.has(j.id)))&&(!applyAttendance||(attendanceMode==='zero'?(Number(j.publico)||0)===0:(Number(j.publico)||0)>0))&&(!filter.camp||j.campeonato_id===filter.camp)&&(!filter.year||j.data.startsWith(filter.year))&&(!filter.club||j.casa_id===filter.club||j.fora_id===filter.club));
}
function filters({round=false,club=false,lineup=false,attendance=false,metric=false,metricOptions=metricNames,campRequired=false,campValue=filter.camp,yearsList=null,onCampChange=null,onClear=null,roundNav=false}={}){
  const div=document.createElement('div');div.className='filters';
  const campItems=options('campeonatos');
  const filledAll=gamesWithLineupSet();
  const activeGames=realizedGames(filledAll);
  const years=yearsList??[...new Set(activeGames.map(j=>j.data.slice(0,4)))].sort().reverse();
  const clubOptions=matchClubOptions(campValue);
  const lineupMode=filter.lineup||'with';
  const applyLineup=lineup&&lineupMode!=='all';
  const attendanceMode=filter.attendance||'all';
  const applyAttendance=attendance&&attendanceMode!=='all';
  const roundScopeGames=round?activeGames.filter(j=>(!filter.camp||j.campeonato_id===filter.camp)&&(!filter.year||j.data.startsWith(filter.year))&&(!filter.club||j.casa_id===filter.club||j.fora_id===filter.club)&&(!applyLineup||(lineupMode==='with'?filledAll.has(j.id):!filledAll.has(j.id)))&&(!applyAttendance||(attendanceMode==='zero'?(Number(j.publico)||0)===0:(Number(j.publico)||0)>0))):[];
  const rounds=round?roundOptions(roundScopeGames,filter.camp,filter.year):[];
  if(round&&filter.round&&!rounds.some(r=>r.key===filter.round))filter.round='';
  const roundIdx=round&&filter.round?rounds.findIndex(r=>r.key===filter.round):-1;
  const canPrev=roundNav&&rounds.length>0&&(roundIdx===-1||roundIdx>0);
  const canNext=roundNav&&rounds.length>0&&(roundIdx===-1||roundIdx<rounds.length-1);
  const roundSelectHtml=`<select id="round"><option value="">Todas</option>${rounds.map(r=>`<option value="${esc(r.key)}" ${filter.round===r.key?'selected':''}>${esc(r.label)}</option>`).join('')}</select>`;
  const roundHtml=round?(roundNav
    ?`<div class="round-filter-group"><label>Rodada<div class="round-nav-row"><button type="button" class="secondary round-nav-btn" id="round-prev" ${canPrev?'':'disabled'} title="Voltar para a rodada anterior">← Anterior</button>${roundSelectHtml}<button type="button" class="secondary round-nav-btn" id="round-next" ${canNext?'':'disabled'} title="Avançar para a próxima rodada">Próxima →</button></div></label></div>`
    :`<label>Rodada${roundSelectHtml}</label>`):'';
  div.innerHTML=combo('Campeonato','camp',campItems,campValue,!campRequired)+`<label>Ano<select id="year"><option value="">Todos</option>${years.map(y=>`<option ${filter.year===y?'selected':''}>${y}</option>`).join('')}</select></label>`+roundHtml+(club?combo('Clube','club',clubOptions,filter.club,true):'')+(lineup?`<label>Escalação<select id="lineup"><option value="with" ${lineupMode==='with'?'selected':''}>Com escalação</option><option value="without" ${lineupMode==='without'?'selected':''}>Sem escalação</option><option value="all" ${lineupMode==='all'?'selected':''}>Todos</option></select></label>`:'')+(attendance?`<label>Público<select id="attendance-filter"><option value="all" ${attendanceMode==='all'?'selected':''}>Todos</option><option value="zero" ${attendanceMode==='zero'?'selected':''}>Sem público (0 ou vazio)</option><option value="with" ${attendanceMode==='with'?'selected':''}>Com público (&gt; 0)</option></select></label>`:'')+(metric?`<label>Indicador do gráfico<select id="metric">${Object.entries(metricOptions).map(([k,v])=>`<option value="${k}" ${filter.metric===k?'selected':''}>${v}</option>`).join('')}</select></label>`:'')+'<button class="secondary" type="button" id="clearfilters">Limpar filtros</button>';
  content.append(div);
  const campCombo=bindCombo(div,'camp',campItems,v=>{
    if(onCampChange){onCampChange(v);return}
    filter.camp=v;if(!matchClubOptions(v).some(x=>x.id===filter.club))filter.club='';if(page==='jogos'){filter.round='';jogosAutoRound=true}gamePage=1;clubPage=1;render()
  },!campRequired,campRequired?{restoreOnEmpty:()=>{const current=campItems.find(x=>x.id===campValue);if(current)campCombo.choose(current,false)}}:{});
  if(club)bindCombo(div,'club',clubOptions,v=>{filter.club=v;if(page==='jogos'){filter.round='';jogosAutoRound=true}gamePage=1;clubPage=1;render()},true);
  div.querySelector('#year').onchange=e=>{filter.year=e.target.value;if(page==='jogos'){filter.round='';jogosAutoRound=true}gamePage=1;clubPage=1;render()};
  if(round){
    div.querySelector('#round').onchange=e=>{jogosAutoRound=false;filter.round=e.target.value;gamePage=1;render()};
    if(roundNav){
      div.querySelector('#round-prev')?.addEventListener('click',()=>{
        if(!rounds.length)return;
        jogosAutoRound=false;
        filter.round=roundIdx>0?rounds[roundIdx-1].key:rounds[rounds.length-1].key;
        gamePage=1;render();
      });
      div.querySelector('#round-next')?.addEventListener('click',()=>{
        if(!rounds.length)return;
        jogosAutoRound=false;
        filter.round=roundIdx>=0?rounds[Math.min(rounds.length-1,roundIdx+1)].key:rounds[0].key;
        gamePage=1;render();
      });
    }
  }
  if(lineup)div.querySelector('#lineup').onchange=e=>{filter.lineup=e.target.value;if(e.target.value==='with'){jogosAutoRound=true;filter.round=''}else{jogosAutoRound=false}gamePage=1;render()};
  if(attendance)div.querySelector('#attendance-filter').onchange=e=>{filter.attendance=e.target.value;if(e.target.value==='zero'){jogosAutoRound=false;filter.round=''}gamePage=1;render()};
  if(metric)div.querySelector('#metric').onchange=e=>{filter.metric=e.target.value;render()};
  div.querySelector('#clearfilters').onclick=()=>{if(onClear){onClear();return}jogosAutoRound=false;filter={camp:'',year:'',club:'',round:'',metric:'media',lineup:'with',attendance:'all'};gamePage=1;clubPage=1;render()};
}
function readPins(){try{const raw=JSON.parse(localStorage.getItem('pd-game-pins:'+user?.id)||'{}');return {campeonato_id:typeof raw.campeonato_id==='string'&&get('campeonatos',raw.campeonato_id)?raw.campeonato_id:'',rodada:typeof raw.rodada==='string'?raw.rodada.trim():'',data:typeof raw.data==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw.data)?raw.data:''}}catch{return {campeonato_id:'',rodada:'',data:''}}}
function storePins(pins){localStorage.setItem('pd-game-pins:'+user?.id,JSON.stringify(pins))}
function pinField(markup,key){return `<div class="pin-field">${markup}<button type="button" class="pin-toggle" data-pin="${key}" aria-pressed="false" tabindex="-1">Fixar</button></div>`}
function buildInitialLineupState(gameId,homeId,awayId,gameObj,override=null){
  const makeSide=(side,clubId)=>{
    const savedPlayers=override?.lineupRows
      ? override.lineupRows.filter(r=>r.lado===side)
      : (gameId?data.jogo_jogadores.filter(r=>r.jogo_id===gameId&&r.lado===side):[]);
    const savedStarters=savedPlayers.filter(r=>r.tipo==='titular').sort((a,b)=>(a.ordem||0)-(b.ordem||0));
    const savedSubs=savedPlayers.filter(r=>r.tipo==='reserva').sort((a,b)=>(a.ordem||0)-(b.ordem||0));
    let savedGoalEvents=[];
    if(override?.goalEventRows){
      savedGoalEvents=override.goalEventRows
        .filter(r=>r.lado===side)
        .sort((a,b)=>(a.ordem||0)-(b.ordem||0))
        .map(r=>({autor_id:r.autor_id||'',assistente_id:r.assistente_id||''}));
    }else if(gameId&&(data.jogo_gol_eventos||[]).some(r=>r.jogo_id===gameId&&r.lado===side)){
      savedGoalEvents=(data.jogo_gol_eventos||[])
        .filter(r=>r.jogo_id===gameId&&r.lado===side)
        .sort((a,b)=>(a.ordem||0)-(b.ordem||0))
        .map(r=>({autor_id:r.autor_id||'',assistente_id:r.assistente_id||''}));
    }else{
      // Compatibilidade com partidas salvas antes de jogo_gol_eventos: expande jogo_gols e jogo_assistencias
      const legacyGoals=override?.goalRows
        ? override.goalRows.filter(r=>r.lado===side)
        : (gameId?data.jogo_gols.filter(r=>r.jogo_id===gameId&&r.lado===side):[]);
      const legacyAssists=override?.assistRows
        ? override.assistRows.filter(r=>r.lado===side)
        : (gameId?(data.jogo_assistencias||[]).filter(r=>r.jogo_id===gameId&&r.lado===side):[]);
      for(const g of legacyGoals){
        const count=Math.max(1,Number(g.gols)||1);
        for(let k=0;k<count;k++)savedGoalEvents.push({autor_id:g.jogador_id||'',assistente_id:''});
      }
      for(const a of legacyAssists){
        const count=Math.max(1,Number(a.assistencias)||1);
        for(let k=0;k<count;k++){
          const slot=savedGoalEvents.find(ev=>!ev.assistente_id&&ev.autor_id!==a.jogador_id);
          if(slot)slot.assistente_id=a.jogador_id||'';
        }
      }
    }
    const savedCoachId=(gameId||override)?(side==='casa'?(gameObj?.tecnico_casa_id??''):(gameObj?.tecnico_fora_id??'')):defaultCoachForClub(clubId);
    return {
      clubId:clubId||'',
      formation:side==='casa'?(gameObj?.formacao_casa??''):(gameObj?.formacao_fora??''),
      starters:Array.from({length:11},(_,i)=>({jogador_id:savedStarters[i]?.jogador_id??'',substituido:Boolean(savedStarters[i]?.substituido),numero_camisa:savedStarters[i]?.numero_camisa??null})),
      subs:Array.from({length:MAX_SUBS},(_,i)=>({jogador_id:savedSubs[i]?.jogador_id??'',substituido:Boolean(savedSubs[i]?.substituido),numero_camisa:savedSubs[i]?.numero_camisa??null})),
      coachId:savedCoachId,
      goals:savedGoalEvents,
      ownGoals:Number(side==='casa'?(gameObj?.gols_contra_casa??0):(gameObj?.gols_contra_fora??0))||0
    };
  };
  return {casa:makeSide('casa',homeId),fora:makeSide('fora',awayId)};
}
function reconcileSideGoals(st,score){
  const own=Math.max(0,Number.isInteger(st.ownGoals)?st.ownGoals:0);
  const target=Math.max(0,score-own);
  if(target===0){st.goals=[];return}
  while(st.goals.length>target){
    let idx=-1;
    for(let i=st.goals.length-1;i>=0;i--){if(!st.goals[i].autor_id){idx=i;break}}
    if(idx>=0)st.goals.splice(idx,1);
    else st.goals.pop();
  }
  while(st.goals.length<target){st.goals.push({autor_id:'',assistente_id:''})}
}
function refreshGameListIfVisible(){
  if(page==='jogos'&&jogosView==='list'){
    if(jogosTab==='realizados'&&content.querySelector('#game-list'))renderGameList();
    else if(jogosTab==='futuros'||jogosTab==='adiados')jogos();
  }
}
function findMatchingFutureGameForSaved(gamePayload,explicitFutureId=null){
  if(explicitFutureId){
    const direct=get('jogos_futuros',explicitFutureId);
    if(direct)return direct;
  }
  const camp=get('campeonatos',gamePayload.campeonato_id);
  const seasonKey=canonicalSeasonKey(seasonOf(gamePayload.data,camp));
  const isMisto=camp?.formato==='misto';
  const rKey=roundKey(gamePayload.rodada);
  const casaKey=gameSideKey(gamePayload,'casa');
  const foraKey=gameSideKey(gamePayload,'fora');
  if(!casaKey||!foraKey)return null;
  return (data.jogos_futuros||[]).find(jf=>
    jf.campeonato_id===gamePayload.campeonato_id
    &&canonicalSeasonKey(jf.temporada)===seasonKey
    &&gameSideKey(jf,'casa')===casaKey
    &&gameSideKey(jf,'fora')===foraKey
    &&(!isMisto||roundKey(jf.rodada)===rKey)
  )||null;
}
function resolveTrackedGameId(rawId){
  let id=rawId||null;
  const seen=new Set();
  while(id&&resolvedGameIds.has(id)&&!seen.has(id)){
    seen.add(id);
    id=resolvedGameIds.get(id);
  }
  return id;
}
function updateTrackedGameId(oldId,newId){
  if(!oldId||!newId||oldId===newId)return;
  resolvedGameIds.set(oldId,newId);
  if(lastInsertedGame&&lastInsertedGame.id===oldId)lastInsertedGame={...lastInsertedGame,id:newId};
  if(lineupBatchQueue?.items?.length){
    for(const it of lineupBatchQueue.items){
      if(it.savedGameId===oldId)it.savedGameId=newId;
    }
    if(lineupBatchQueue.lastSavedGameId===oldId)lineupBatchQueue.lastSavedGameId=newId;
  }
}
function hasEditableTrackedGame(rawId){
  if(!rawId)return false;
  const id=resolveTrackedGameId(rawId);
  if(inFlightGameSaves.has(id)||inFlightGameSaves.has(rawId))return true;
  if(get('jogos',id))return true;
  const errId=failedGameSaveErrIds.get(rawId)||failedGameSaveErrIds.get(id);
  if(errId&&bgSaveErrors.some(e=>e.id===errId))return true;
  return false;
}
function getLastSavedBatchTarget(q){
  if(!q?.items?.length)return null;
  if(q.lastSavedItemId){
    const idx=q.items.findIndex(it=>it.id===q.lastSavedItemId&&it.status==='saved'&&hasEditableTrackedGame(it.savedGameId));
    if(idx>=0)return {item:q.items[idx],index:idx};
  }
  for(let i=q.items.length-1;i>=0;i--){
    const it=q.items[i];
    if(it.status==='saved'&&hasEditableTrackedGame(it.savedGameId))return {item:it,index:i};
  }
  return null;
}
async function openRecentGameForEdit(rawGameId,{triggerBtn=null,batchItemIndex=null}={}){
  if(!rawGameId)return;
  let gameId=resolveTrackedGameId(rawGameId);
  const inFlight=inFlightGameSaves.get(gameId)||inFlightGameSaves.get(rawGameId);
  if(inFlight){
    const prevText=triggerBtn?.textContent;
    if(triggerBtn){
      triggerBtn.disabled=true;
      if(triggerBtn.dataset.batchJump===undefined)triggerBtn.textContent='Aguardando salvamento…';
    }
    notify('Aguardando o salvamento da partida ser concluído para abrir a edição…');
    const res=await inFlight;
    if(triggerBtn&&triggerBtn.isConnected){
      triggerBtn.disabled=false;
      if(triggerBtn.dataset.batchJump===undefined&&prevText!=null)triggerBtn.textContent=prevText;
    }
    if(page!=='jogos'||jogosView!=='form'||edit)return;
    if(!res?.ok){
      if(res?.errId&&bgSaveErrors.some(e=>e.id===res.errId)){
        loadBgFailedGame(res.errId);
      }else{
        notify('Não foi possível abrir o último jogo pois o salvamento falhou.',true);
      }
      return;
    }
    gameId=res.id;
  }
  gameId=resolveTrackedGameId(gameId);
  let g=get('jogos',gameId);
  if(!g){
    const errId=failedGameSaveErrIds.get(rawGameId)||failedGameSaveErrIds.get(gameId);
    if(errId&&bgSaveErrors.some(e=>e.id===errId)){
      loadBgFailedGame(errId);
      return;
    }
    notify('A partida salva não foi encontrada para edição.',true);
    return;
  }
  if(g._pending){
    notify('A partida ainda está sendo salva. Tente novamente em instantes.',true);
    return;
  }
  returnToGameFormAfterEdit=true;
  editingBatchItemIndex=Number.isInteger(batchItemIndex)?batchItemIndex:null;
  openGameEdit(gameId,'',{preserveReturn:true});
}
function enqueueBackgroundGameSave({editId=null,gamePayload,lineupRows,goalRows,assistRows=[],goalEventRows=[],futureGameId=null}){
  const wasEdit=Boolean(editId);
  const ocupacao=(gamePayload.capacidade&&gamePayload.publico!=null)?(Number(gamePayload.publico)*100/Number(gamePayload.capacidade)):null;
  const vencedor_id=Number(gamePayload.gols_casa)>Number(gamePayload.gols_fora)
    ? (gamePayload.casa_id||null)
    : Number(gamePayload.gols_fora)>Number(gamePayload.gols_casa)
      ? (gamePayload.fora_id||null)
      : null;
  const tempId=wasEdit?editId:`temp-game-${++optimisticSeq}-${Date.now()}`;
  const prevInFlight=inFlightGameSaves.get(tempId)||null;
  let resolveSave=()=>{};
  const savePromise=new Promise(r=>{resolveSave=r});
  inFlightGameSaves.set(tempId,savePromise);
  const prevGame=wasEdit?get('jogos',editId):null;
  const prevLineup=wasEdit?data.jogo_jogadores.filter(r=>r.jogo_id===editId):[];
  const prevGoals=wasEdit?data.jogo_gols.filter(r=>r.jogo_id===editId):[];
  const prevAssists=wasEdit?(data.jogo_assistencias||[]).filter(r=>r.jogo_id===editId):[];
  const prevGoalEvents=wasEdit?(data.jogo_gol_eventos||[]).filter(r=>r.jogo_id===editId):[];
  const matchedFuture=!wasEdit?findMatchingFutureGameForSaved(gamePayload,futureGameId):null;

  const optimisticGame={...(prevGame||{}),...gamePayload,adiado:false,id:tempId,ocupacao:prevGame?.ocupacao_manual??ocupacao,vencedor_id,_pending:true};
  const optimisticLineup=lineupRows.map((r,i)=>({...r,id:`${tempId}-lj-${++optimisticSeq}-${i}`,jogo_id:tempId,_pending:true}));
  const optimisticGoals=goalRows.map((r,i)=>({...r,id:`${tempId}-lg-${++optimisticSeq}-${i}`,jogo_id:tempId,_pending:true}));
  const optimisticAssists=assistRows.map((r,i)=>({...r,id:`${tempId}-la-${++optimisticSeq}-${i}`,jogo_id:tempId,_pending:true}));
  const optimisticGoalEvents=goalEventRows.map((r,i)=>({...r,id:`${tempId}-le-${++optimisticSeq}-${i}`,jogo_id:tempId,_pending:true}));

  if(wasEdit){
    data.jogos=data.jogos.map(j=>j.id===editId?optimisticGame:j);
    data.jogo_jogadores=[...data.jogo_jogadores.filter(r=>r.jogo_id!==editId),...optimisticLineup];
    data.jogo_gols=[...data.jogo_gols.filter(r=>r.jogo_id!==editId),...optimisticGoals];
    data.jogo_assistencias=[...(data.jogo_assistencias||[]).filter(r=>r.jogo_id!==editId),...optimisticAssists];
    data.jogo_gol_eventos=[...(data.jogo_gol_eventos||[]).filter(r=>r.jogo_id!==editId),...optimisticGoalEvents];
  }else{
    data.jogos=[...data.jogos,optimisticGame];
    data.jogo_jogadores=[...data.jogo_jogadores,...optimisticLineup];
    data.jogo_gols=[...data.jogo_gols,...optimisticGoals];
    data.jogo_assistencias=[...(data.jogo_assistencias||[]),...optimisticAssists];
    data.jogo_gol_eventos=[...(data.jogo_gol_eventos||[]),...optimisticGoalEvents];
    if(matchedFuture){
      data.jogos_futuros=(data.jogos_futuros||[]).filter(jf=>jf.id!==matchedFuture.id);
    }
  }

  pendingBgSaves++;
  updateConnectionStatus();
  renderPositionConflicts();

  const label=`${gameClubName(gamePayload,'casa')} ${gamePayload.gols_casa} x ${gamePayload.gols_fora} ${gameClubName(gamePayload,'fora')} (${date(gamePayload.data)})`;
  bgSaveQueue.push(async()=>{
    let insertedId=null;
    try{
      if(prevInFlight)await prevInFlight;
      let savedGame=null;
      if(wasEdit){
        const [updRes,delLineupRes,delGoalsRes,delAssistsRes,delEventsRes]=await Promise.all([
          db.from('jogos').update(gamePayload).eq('id',editId).select('*').single(),
          db.from('jogo_jogadores').delete().eq('jogo_id',editId),
          db.from('jogo_gols').delete().eq('jogo_id',editId),
          (!assistSchemaPending||assistRows.length||prevAssists.length)?db.from('jogo_assistencias').delete().eq('jogo_id',editId):Promise.resolve({error:null}),
          (!assistSchemaPending||goalEventRows.length||prevGoalEvents.length)?db.from('jogo_gol_eventos').delete().eq('jogo_id',editId):Promise.resolve({error:null})
        ]);
        if(updRes.error)throw updRes.error;
        if(delLineupRes.error)throw delLineupRes.error;
        if(delGoalsRes.error)throw delGoalsRes.error;
        if(delAssistsRes.error&&!(isMissingTableError(delAssistsRes.error)&&!assistRows.length))throw delAssistsRes.error;
        if(delEventsRes.error&&!(isMissingTableError(delEventsRes.error)&&!goalEventRows.length))throw delEventsRes.error;
        savedGame=updRes.data;
      }else{
        const {data:row,error}=await db.from('jogos').insert(gamePayload).select('*').single();
        if(error)throw error;
        if(!row?.id)throw new Error('O banco não retornou a partida cadastrada.');
        savedGame=row;
        insertedId=savedGame.id;
      }
      const lineupPayload=lineupRows.map(r=>({...r,jogo_id:savedGame.id}));
      const goalPayload=goalRows.map(r=>({...r,jogo_id:savedGame.id}));
      const assistPayload=assistRows.map(r=>({...r,jogo_id:savedGame.id}));
      const eventPayload=goalEventRows.map(r=>({...r,jogo_id:savedGame.id}));
      const [lineupRes,goalsRes,assistsRes,eventsRes]=await Promise.all([
        lineupPayload.length?db.from('jogo_jogadores').insert(lineupPayload).select('*'):Promise.resolve({data:[],error:null}),
        goalPayload.length?db.from('jogo_gols').insert(goalPayload).select('*'):Promise.resolve({data:[],error:null}),
        assistPayload.length?db.from('jogo_assistencias').insert(assistPayload).select('*'):Promise.resolve({data:[],error:null}),
        eventPayload.length?db.from('jogo_gol_eventos').insert(eventPayload).select('*'):Promise.resolve({data:[],error:null})
      ]);
      if(lineupRes.error)throw lineupRes.error;
      if(goalsRes.error)throw goalsRes.error;
      if(assistsRes.error)throw assistsRes.error;
      if(eventsRes.error)throw eventsRes.error;
      if(matchedFuture){
        try{await db.from('jogos_futuros').delete().eq('id',matchedFuture.id)}catch{}
      }

      const savedLineup=lineupRes.data||lineupPayload;
      const savedGoals=goalsRes.data||goalPayload;
      const savedAssists=assistsRes.data||assistPayload;
      const savedEvents=eventsRes.data||eventPayload;
      let replaced=false;
      data.jogos=data.jogos.map(j=>{if(j.id===tempId){replaced=true;return savedGame}return j});
      if(!replaced&&!data.jogos.some(j=>j.id===savedGame.id))data.jogos=[...data.jogos,savedGame];
      data.jogo_jogadores=[...data.jogo_jogadores.filter(r=>r.jogo_id!==tempId&&r.jogo_id!==savedGame.id),...savedLineup];
      data.jogo_gols=[...data.jogo_gols.filter(r=>r.jogo_id!==tempId&&r.jogo_id!==savedGame.id),...savedGoals];
      data.jogo_assistencias=[...(data.jogo_assistencias||[]).filter(r=>r.jogo_id!==tempId&&r.jogo_id!==savedGame.id),...savedAssists];
      data.jogo_gol_eventos=[...(data.jogo_gol_eventos||[]).filter(r=>r.jogo_id!==tempId&&r.jogo_id!==savedGame.id),...savedEvents];
      if(savedGame?.id&&savedGame.id!==tempId)updateTrackedGameId(tempId,savedGame.id);
      failedGameSaveErrIds.delete(tempId);
      if(savedGame?.id)failedGameSaveErrIds.delete(savedGame.id);
      scheduleCachePersist(matchedFuture?['jogos','jogo_jogadores','jogo_gols','jogo_assistencias','jogo_gol_eventos','jogos_futuros']:['jogos','jogo_jogadores','jogo_gols','jogo_assistencias','jogo_gol_eventos']);
      refreshGameListIfVisible();
      renderPositionConflicts();
      resolveSave({ok:true,id:savedGame.id});
    }catch(e){
      if(insertedId){try{await db.from('jogos').delete().eq('id',insertedId)}catch{}}
      if(wasEdit&&prevGame){
        data.jogos=data.jogos.map(j=>j.id===editId?prevGame:j);
        data.jogo_jogadores=[...data.jogo_jogadores.filter(r=>r.jogo_id!==editId),...prevLineup];
        data.jogo_gols=[...data.jogo_gols.filter(r=>r.jogo_id!==editId),...prevGoals];
        data.jogo_assistencias=[...(data.jogo_assistencias||[]).filter(r=>r.jogo_id!==editId),...prevAssists];
        data.jogo_gol_eventos=[...(data.jogo_gol_eventos||[]).filter(r=>r.jogo_id!==editId),...prevGoalEvents];
      }else{
        data.jogos=data.jogos.filter(j=>j.id!==tempId);
        data.jogo_jogadores=data.jogo_jogadores.filter(r=>r.jogo_id!==tempId);
        data.jogo_gols=data.jogo_gols.filter(r=>r.jogo_id!==tempId);
        data.jogo_assistencias=(data.jogo_assistencias||[]).filter(r=>r.jogo_id!==tempId);
        data.jogo_gol_eventos=(data.jogo_gol_eventos||[]).filter(r=>r.jogo_id!==tempId);
        if(matchedFuture&&!(data.jogos_futuros||[]).some(jf=>jf.id===matchedFuture.id)){
          data.jogos_futuros=[...(data.jogos_futuros||[]),matchedFuture];
        }
      }
      const isClosedGatesSchemaErr=Boolean(gamePayload.portoes_fechados)&&(isMissingColumnError(e)||e.code==='PGRST204');
      const isNullPublicoSchemaErr=gamePayload.publico===null&&e.code==='23502'&&/publico/i.test(e.message||'');
      const isTwoLegRoundTriggerErr=campSupportsPhases(get('campeonatos',gamePayload.campeonato_id))&&e.code==='23514'&&/j[aá] possui jogo cadastrado nesta rodada/i.test(e.message||'');
      const isUnregClubSchemaErr=(!gamePayload.casa_id||!gamePayload.fora_id)&&(e.code==='23502'||isMissingColumnError(e));
      const isAssistSchemaErr=(assistRows.length>0||goalEventRows.length>0)&&isMissingTableError(e);
      const msg=isClosedGatesSchemaErr
        ?'Execute o arquivo migration_portoes_fechados.sql no SQL Editor do Supabase antes de salvar partidas com portões fechados.'
        :isNullPublicoSchemaErr
          ?'Execute o arquivo migration_publico_opcional.sql no SQL Editor do Supabase antes de salvar partidas sem público informado.'
          :isTwoLegRoundTriggerErr
            ?'Execute o arquivo migration_jogos_ida_volta_rodada.sql no SQL Editor do Supabase para permitir jogos de ida e volta na mesma rodada/fase.'
            :isAssistSchemaErr
              ?'Execute os arquivos migration_assistencias.sql e migration_gol_eventos.sql no SQL Editor do Supabase antes de salvar gols/assistências.'
              :isUnregClubSchemaErr
                ?'Execute o arquivo migration_formatos_clube_avulso.sql no SQL Editor do Supabase antes de salvar partidas com clube não cadastrado.'
                :isMissingTableError(e)||e.code==='PGRST204'||/column .* does not exist|schema cache/i.test(e.message||'')
                  ?'Execute os arquivos de migração SQL no SQL Editor do Supabase antes de salvar partidas.'
                  :(e.message||'Não foi possível salvar a partida.');
      const bgErr={
        id:`bgerr-${++optimisticSeq}`,
        type:'game',
        label,
        message:msg,
        editId:wasEdit?editId:null,
        futureGameId:matchedFuture?.id||null,
        gamePayload:{...gamePayload},
        lineupRows:lineupRows.map(r=>({...r})),
        goalRows:goalRows.map(r=>({...r})),
        assistRows:assistRows.map(r=>({...r})),
        goalEventRows:goalEventRows.map(r=>({...r}))
      };
      bgSaveErrors=[...bgSaveErrors,bgErr];
      failedGameSaveErrIds.set(tempId,bgErr.id);
      renderBgErrors();
      renderPositionConflicts();
      notify(`Erro ao salvar "${label}" em segundo plano: ${msg}`,true);
      if(page==='jogos'&&jogosView==='list')jogos();
      resolveSave({ok:false,errId:bgErr.id,error:msg});
    }finally{
      if(inFlightGameSaves.get(tempId)===savePromise)inFlightGameSaves.delete(tempId);
      pendingBgSaves=Math.max(0,pendingBgSaves-1);
      updateConnectionStatus();
    }
  });
  drainBgSaveQueue();
  return {tempId,promise:savePromise};
}
function retryBgGameSave(errId){
  const err=bgSaveErrors.find(e=>e.id===errId);
  if(!err)return;
  const maxPos=championshipClubLimit(err.gamePayload.campeonato_id,err.gamePayload.data,{
    casa_id:err.gamePayload.casa_id,
    fora_id:err.gamePayload.fora_id,
    casa_nome:err.gamePayload.casa_nome||'',
    fora_nome:err.gamePayload.fora_nome||'',
    editId:err.editId||null
  });
  const errPosCasa=parseValidPosition(err.gamePayload.posicao_casa);
  const errPosFora=parseValidPosition(err.gamePayload.posicao_fora);
  if(maxPos!==null&&((errPosCasa!==null&&errPosCasa>maxPos)||(errPosFora!==null&&errPosFora>maxPos))){
    const badPos=errPosCasa!==null&&errPosCasa>maxPos?errPosCasa:errPosFora;
    notify(`Não foi possível reenviar "${err.label}": a posição (${badPos}º) não pode ser maior que o número de clubes do campeonato ${name('campeonatos',err.gamePayload.campeonato_id)} (${maxPos}).`,true);
    return;
  }
  const posConflicts=findPositionConflictsForGame({...err.gamePayload,editId:err.editId||null});
  if(posConflicts.sameGame||posConflicts.entries.length){
    const msg=posConflicts.sameGame
      ?`Não foi possível reenviar "${err.label}": mandante e visitante estão na mesma posição (${posConflicts.posCasa}º).`
      :`Não foi possível reenviar "${err.label}": posição duplicada na rodada ${err.gamePayload.rodada} (${name('campeonatos',err.gamePayload.campeonato_id)} · ${posConflicts.season}).`;
    notifyWithLinks(msg,posConflicts.entries.map(c=>({
      gameId:c.otherGame.id,
      focusField:c.otherSide==='casa'?'posicao_casa':'posicao_fora',
      label:`Editar ${gameClubName(c.otherGame,'casa')} x ${gameClubName(c.otherGame,'fora')} (${c.pos}º)`
    })),true);
    return;
  }
  bgSaveErrors=bgSaveErrors.filter(e=>e.id!==errId);
  renderBgErrors();
  notify(`Reenviando "${err.label}" em segundo plano…`);
  enqueueBackgroundGameSave({editId:err.editId,gamePayload:err.gamePayload,lineupRows:err.lineupRows,goalRows:err.goalRows,assistRows:err.assistRows||[],goalEventRows:err.goalEventRows||[],futureGameId:err.futureGameId||null});
  refreshGameListIfVisible();
}
function loadBgFailedGame(errId){
  const err=bgSaveErrors.find(e=>e.id===errId);
  if(!err)return;
  bgSaveErrors=bgSaveErrors.filter(e=>e.id!==errId);
  renderBgErrors();
  page='jogos';
  jogosView='form';
  edit=err.editId||null;
  pendingGameRestore={editId:err.editId,gamePayload:{...err.gamePayload},lineupRows:err.lineupRows,goalRows:err.goalRows,assistRows:err.assistRows||[],goalEventRows:err.goalEventRows||[]};
  render();
  notify(`Dados da partida "${err.label}" reabertos no formulário para revisão.`,true);
}
function findNextUnsavedGameIndex(q,fromIndex){
  if(!q?.items?.length)return -1;
  const n=q.items.length;
  for(const wanted of ['pending','skipped']){
    for(let step=1;step<=n;step++){
      const i=(fromIndex+step)%n;
      if(q.items[i].status===wanted)return i;
    }
  }
  return -1;
}
function findPrevUnsavedGameIndex(q,fromIndex){
  if(!q?.items?.length)return -1;
  const n=q.items.length;
  for(let step=1;step<n;step++){
    const i=(fromIndex-step+n)%n;
    if(q.items[i].status!=='saved')return i;
  }
  return -1;
}
function matchBatchClubName(rawNames,preferredPool,allPool,aliases,opts={}){
  for(const raw of rawNames){
    const key=normalizePlayerKey(raw);
    if(!key)continue;
    const aliasId=aliases?.[key];
    if(aliasId){
      const fromPref=preferredPool.find(c=>c.id===aliasId);
      if(fromPref)return fromPref;
      const fromAll=allPool.find(c=>c.id===aliasId);
      if(fromAll)return fromAll;
    }
  }
  for(const raw of rawNames){
    if(!raw)continue;
    if(preferredPool.length){
      const m=matchClubByPastedName(raw,preferredPool,opts);
      if(m)return m;
    }
  }
  for(const raw of rawNames){
    if(!raw)continue;
    const m=matchClubByPastedName(raw,allPool,opts);
    if(m)return m;
  }
  return null;
}
function isoDateDiffDays(a,b){
  if(!a||!b)return Infinity;
  const ta=Date.parse(`${String(a).slice(0,10)}T00:00:00Z`);
  const tb=Date.parse(`${String(b).slice(0,10)}T00:00:00Z`);
  if(!Number.isFinite(ta)||!Number.isFinite(tb))return Infinity;
  return Math.abs(ta-tb)/86400000;
}
function samePastedClubName(a,b){
  const ka=normalizePlayerKey(a), kb=normalizePlayerKey(b);
  if(!ka||!kb)return false;
  if(ka===kb)return true;
  const ha=extractClubCountryHint(a), hb=extractClubCountryHint(b);
  if(ha&&hb&&ha!==hb)return false;
  const ca=clubCoreTokens(a), cb=clubCoreTokens(b);
  const csa=ca.join(' '), csb=cb.join(' ');
  if(csa&&csb&&csa===csb)return true;
  if(ca.length&&cb.length){
    const aInB=ca.every(t=>kb.split(' ').includes(t))&&ca.some(t=>t.length>=4);
    const bInA=cb.every(t=>ka.split(' ').includes(t))&&cb.some(t=>t.length>=4);
    if(aInB||bInA)return true;
  }
  return false;
}
function matchPastedRoundToCamp(rodadaRaw,campId='',isoDate=''){
  const raw=String(rodadaRaw??'').trim();
  if(!raw)return '';
  const stripped=raw
    .replace(/\s*[-–—]\s*jogos?\s+de\s+(?:ida|volta)\b.*$/i,'')
    .replace(/\s*\((?:jogo\s+de\s+)?(?:ida|volta)\)\s*$/i,'')
    .replace(/\s+-\s*(?:ida|volta)\s*$/i,'')
    .trim();
  const base=stripped||raw;
  const normBase=normalizeText(base);
  const normRaw=normalizeText(raw);

  const configuredPhases=campId?(getChampionshipPhaseRule(campId,isoDate)?.fases||[]):[];
  const existingRounds=[];
  if(campId){
    const seen=new Set(configuredPhases.map(roundKey));
    for(const j of [...(data.jogos||[]),...(data.jogos_futuros||[])]){
      if(j.campeonato_id!==campId||!j.rodada)continue;
      const rk=roundKey(j.rodada);
      if(rk&&!seen.has(rk)){seen.add(rk);existingRounds.push(String(j.rodada).trim())}
    }
  }
  const pools=[configuredPhases,existingRounds];
  const findByKeys=keys=>{
    const keyList=[...new Set(keys.map(roundKey).filter(Boolean))];
    if(!keyList.length)return '';
    for(const pool of pools){
      for(const k of keyList){
        const hit=pool.find(p=>roundKey(p)===k);
        if(hit)return String(hit).trim();
      }
    }
    return '';
  };

  // 1. Correspondência exata com fase/rodada configurada ou já usada no campeonato
  const direct=findByKeys([raw,base]);
  if(direct)return direct;

  // 2. Rodada numerada explícita ("15ª rodada", "Rodada 15", "Jornada 15")
  const mRound=normBase.match(/^(\d+)\s*[aªoº.]?\s*(?:rodada|jornada)\b/)||normBase.match(/^(?:rodada|jornada|round|matchday)\s*(\d+)\b/);
  if(mRound){
    const num=String(Number(mRound[1]));
    return findByKeys([num,base])||num;
  }

  // 3. Grupo ("Grupo A", "Grupo B", ...)
  const mGroup=normBase.match(/^grupo\s+([a-z0-9]+)\b/i);
  if(mGroup){
    const g=mGroup[1].toUpperCase();
    return findByKeys([`Grupo ${g}`,g])||`Grupo ${g}`;
  }

  // 4. Eliminatória / fase preliminar numerada ("1ª eliminatória", "2ª eliminatória", "3ª eliminatória", "Fase 1")
  const mElim=normBase.match(/^(\d+)\s*[aªoº.]?\s*(?:eliminatoria|fase(?:\s+preliminar|\s+previa)?|pre[\s-]*libertadores|rodada\s+preliminar)\b/)||normBase.match(/^fase\s+(\d+)\b/);
  if(mElim){
    const num=String(Number(mElim[1]));
    const elimHit=findByKeys([base,`Fase ${num}`,`${num}ª fase`,`${num}ª eliminatória`,num]);
    if(elimHit)return elimHit;
  }

  // 5. Fases de mata-mata comuns (Oitavas, Quartas, Semifinal, Final, Playoff)
  const phaseAliases=[
    [/\boitavas\b|^1\/8\b/,['Oitavas de final','Oitavas','1/8']],
    [/\bquartas\b|^1\/4\b/,['Quartas de final','Quartas','1/4']],
    [/\bsemi[\s-]*fina(?:l|is)\b|^1\/2\b/,['Semifinal','Semifinais','Semi-final','1/2']],
    [/^final\b/,['Final']],
    [/\bplay[\s-]*offs?\b/,['Playoff','Playoffs','Play-off']]
  ];
  for(const [rx,aliases] of phaseAliases){
    if(rx.test(normBase)||rx.test(normRaw)){
      const hit=findByKeys(aliases);
      if(hit)return hit;
      return aliases[0];
    }
  }

  return base;
}
function isPhaseLikeRoundRaw(rodadaRaw){
  const n=normalizeText(rodadaRaw);
  if(!n)return false;
  return /\b(eliminatoria|fase|grupo|oitavas|quartas|semi[\s-]*fina|final|play[\s-]*off|1\/8|1\/4|1\/2|1\/16|1\/32)\b/.test(n);
}
function inferCampForClubs(homeId,awayId,{rodadaRaw='',baseCampId=''}={}){
  const homeObj=homeId?get('clubes',homeId):null;
  const awayObj=awayId?get('clubes',awayId):null;
  if(!homeObj&&!awayObj)return '';
  const allCamps=data.campeonatos||[];
  const compatible=allCamps.filter(c=>
    (!homeObj||clubMatchesCampCountry(homeObj,c))
    &&(!awayObj||clubMatchesCampCountry(awayObj,c))
  );
  if(!compatible.length)return '';
  if(compatible.length===1)return compatible[0].id;
  const diffCountry=Boolean(homeObj?.pais&&awayObj?.pais&&normalizeText(homeObj.pais)!==normalizeText(awayObj.pais));
  const phaseHint=isPhaseLikeRoundRaw(rodadaRaw);
  if(phaseHint){
    const phaseCamps=compatible.filter(c=>campSupportsPhases(c));
    if(phaseCamps.length===1)return phaseCamps[0].id;
  }
  if(!diffCountry&&homeObj?.pais){
    const sameCountry=compatible.filter(c=>normalizeText(c.pais)===normalizeText(homeObj.pais));
    if(sameCountry.length===1&&!phaseHint)return sameCountry[0].id;
  }
  if(baseCampId&&compatible.some(c=>c.id===baseCampId))return baseCampId;
  return '';
}
function resolveBatchGamePrefill(item,queue){
  const pins=readPins();
  let baseCampId=queue?.lastCampId||pins.campeonato_id||'';
  let campObjBase=baseCampId?get('campeonatos',baseCampId):null;
  const allClubs=options('clubes');
  let preferredClubs=baseCampId?matchClubOptions(baseCampId):allClubs;
  let fallbackClubs=baseCampId&&preferredClubs.length?preferredClubs:allClubs;
  let homeClub=matchBatchClubName([item.casaRaw,item.parsed?.sides?.casa?.clubName],preferredClubs,fallbackClubs,queue?.clubAliases,{camp:campObjBase});
  let awayClub=matchBatchClubName(
    [item.foraRaw,item.parsed?.sides?.fora?.clubName],
    preferredClubs.filter(c=>c.id!==homeClub?.id),
    fallbackClubs.filter(c=>c.id!==homeClub?.id),
    queue?.clubAliases,
    {camp:campObjBase}
  );
  // Se o campeonato base (ex.: "Brasileiro" fixado) não contém um dos clubes (país incompatível),
  // tenta identificar o clube no cadastro geral e reajustar o campeonato (ex.: Mirassol x LDU -> Copa Libertadores).
  // Se o usuário fixou o campeonato e os clubes são compatíveis, mantém sempre o campeonato informado.
  const campIsPinned=Boolean(pins.campeonato_id&&pins.campeonato_id===baseCampId);
  if(campObjBase&&(!homeClub||!awayClub||(!campIsPinned&&isPhaseLikeRoundRaw(item.rodadaRaw)&&!campSupportsPhases(campObjBase)))){
    const altHome=homeClub||matchBatchClubName([item.casaRaw,item.parsed?.sides?.casa?.clubName],allClubs,allClubs,queue?.clubAliases,{});
    const altAway=awayClub||matchBatchClubName(
      [item.foraRaw,item.parsed?.sides?.fora?.clubName],
      allClubs.filter(c=>c.id!==altHome?.id),
      allClubs.filter(c=>c.id!==altHome?.id),
      queue?.clubAliases,
      {}
    );
    const homeMismatch=Boolean(altHome&&!clubMatchesCampCountry(get('clubes',altHome.id),campObjBase));
    const awayMismatch=Boolean(altAway&&!clubMatchesCampCountry(get('clubes',altAway.id),campObjBase));
    const phaseMismatch=Boolean(!campIsPinned&&isPhaseLikeRoundRaw(item.rodadaRaw)&&!campSupportsPhases(campObjBase));
    if(homeMismatch||awayMismatch||phaseMismatch){
      let nextCampId='';
      const altHomeKey=gameSideKey({casa_id:altHome?.id||null,casa_nome:altHome?'':String(item.casaRaw||item.parsed?.sides?.casa?.clubName||'').trim()},'casa');
      const altAwayKey=gameSideKey({fora_id:altAway?.id||null,fora_nome:altAway?'':String(item.foraRaw||item.parsed?.sides?.fora?.clubName||'').trim()},'fora');
      if(altHomeKey&&altAwayKey){
        const futCands=(data.jogos_futuros||[]).filter(jf=>gameSideKey(jf,'casa')===altHomeKey&&gameSideKey(jf,'fora')===altAwayKey&&jf.campeonato_id!==baseCampId);
        const futCamps=[...new Set(futCands.map(jf=>jf.campeonato_id).filter(Boolean))];
        if(futCamps.length===1)nextCampId=futCamps[0];
      }
      if(!nextCampId&&item.data&&(altHome||altAway)){
        const altCasaNome=altHome?'':String(item.casaRaw||item.parsed?.sides?.casa?.clubName||'').trim();
        const altForaNome=altAway?'':String(item.foraRaw||item.parsed?.sides?.fora?.clubName||'').trim();
        const sameS=(gId,gName,tId,tName)=>{
          if(gId&&tId)return gId===tId;
          return samePastedClubName(gId?name('clubes',gId):gName,tId?name('clubes',tId):tName);
        };
        const exHit=(data.jogos||[]).find(j=>
          j.campeonato_id!==baseCampId
          &&isoDateDiffDays(j.data,item.data)<=3
          &&sameS(j.casa_id,j.casa_nome,altHome?.id||'',altCasaNome)
          &&sameS(j.fora_id,j.fora_nome,altAway?.id||'',altForaNome)
        );
        if(exHit?.campeonato_id)nextCampId=exHit.campeonato_id;
      }
      if(!nextCampId){
        nextCampId=inferCampForClubs(altHome?.id||'',altAway?.id||'',{rodadaRaw:item.rodadaRaw});
      }
      if(nextCampId&&nextCampId!==baseCampId){
        baseCampId=nextCampId;
        campObjBase=get('campeonatos',nextCampId);
        preferredClubs=matchClubOptions(baseCampId);
        fallbackClubs=preferredClubs.length?preferredClubs:allClubs;
        homeClub=matchBatchClubName([item.casaRaw,item.parsed?.sides?.casa?.clubName],preferredClubs,fallbackClubs,queue?.clubAliases,{camp:campObjBase});
        awayClub=matchBatchClubName(
          [item.foraRaw,item.parsed?.sides?.fora?.clubName],
          preferredClubs.filter(c=>c.id!==homeClub?.id),
          fallbackClubs.filter(c=>c.id!==homeClub?.id),
          queue?.clubAliases,
          {camp:campObjBase}
        );
      }else if(homeMismatch||awayMismatch){
        baseCampId='';
        campObjBase=null;
        homeClub=altHome;
        awayClub=altAway;
      }
    }
  }
  const casaId=homeClub?.id||'';
  const foraId=awayClub?.id||'';
  const casaNome=casaId?'':String(item.casaRaw||item.parsed?.sides?.casa?.clubName||'').trim();
  const foraNome=foraId?'':String(item.foraRaw||item.parsed?.sides?.fora?.clubName||'').trim();

  // Tenta vincular automaticamente a um Jogo Futuro compatível
  let matchedFuture=null;
  const casaKey=gameSideKey({casa_id:casaId||null,casa_nome:casaNome},'casa');
  const foraKey=gameSideKey({fora_id:foraId||null,fora_nome:foraNome},'fora');
  if(casaKey&&foraKey){
    const futureCands=(data.jogos_futuros||[]).filter(jf=>gameSideKey(jf,'casa')===casaKey&&gameSideKey(jf,'fora')===foraKey);
    const pool=baseCampId?futureCands.filter(jf=>jf.campeonato_id===baseCampId):futureCands;
    const seasonFiltered=item.data
      ? pool.filter(jf=>{
          const c=get('campeonatos',jf.campeonato_id);
          return canonicalSeasonKey(jf.temporada)===canonicalSeasonKey(seasonOf(item.data,c));
        })
      : pool;
    const finalPool=seasonFiltered.length?seasonFiltered:pool;
    if(finalPool.length===1){
      matchedFuture=finalPool[0];
    }else if(finalPool.length>1&&item.rodadaRaw){
      const hintCampId=baseCampId||finalPool[0]?.campeonato_id||'';
      const hintRound=matchPastedRoundToCamp(item.rodadaRaw,hintCampId,item.data);
      const hintKey=roundKey(hintRound);
      if(hintKey){
        const byRound=finalPool.filter(jf=>roundKey(jf.rodada)===hintKey);
        if(byRound.length===1)matchedFuture=byRound[0];
      }
    }
  }

  let campId=matchedFuture?.campeonato_id||baseCampId||'';
  if(!campId&&(homeClub||awayClub)){
    campId=inferCampForClubs(casaId,foraId,{rodadaRaw:item.rodadaRaw});
  }
  const rodadaFromPaste=item.rodadaRaw?matchPastedRoundToCamp(item.rodadaRaw,campId,item.data):'';
  const explicitRodada=matchedFuture?.rodada||rodadaFromPaste||'';
  const rodada=explicitRodada||queue?.lastRodada||pins.rodada||'';

  // Verifica se o confronto já existe em Jogos Realizados (com ou sem escalação)
  let existingGame=null, duplicateGame=null;
  const squadOnlyCamp=campOnlySquadLineups(campId);
  const hasMatchup=Boolean((casaId||casaNome)&&(foraId||foraNome)&&(squadOnlyCamp||casaId||foraId));
  if(hasMatchup&&item.data){
    const filled=gamesWithLineupSet();
    const sameSide=(gId,gName,tId,tName)=>{
      if(gId&&tId)return gId===tId;
      const gn=gId?name('clubes',gId):gName;
      const tn=tId?name('clubes',tId):tName;
      return samePastedClubName(gn,tn);
    };
    let found=(data.jogos||[]).find(j=>
      (!campId||j.campeonato_id===campId)
      &&j.data===item.data
      &&sameSide(j.casa_id,j.casa_nome,casaId,casaNome)
      &&sameSide(j.fora_id,j.fora_nome,foraId,foraNome)
    );
    if(!found&&campId){
      const campObj=get('campeonatos',campId);
      const seasonKey=canonicalSeasonKey(seasonOf(item.data,campObj));
      const supportsPhases=campSupportsPhases(campObj);
      const explicitRKey=roundKey(explicitRodada);
      found=(data.jogos||[]).find(j=>
        j.campeonato_id===campId
        &&canonicalSeasonKey(gameSeason(j))===seasonKey
        &&sameSide(j.casa_id,j.casa_nome,casaId,casaNome)
        &&sameSide(j.fora_id,j.fora_nome,foraId,foraNome)
        &&(!supportsPhases||isoDateDiffDays(j.data,item.data)<=3||(explicitRKey&&roundKey(j.rodada)===explicitRKey))
      );
    }
    if(found){
      if(!campId)campId=found.campeonato_id||'';
      if((!filled.has(found.id)||isGamePostponed(found,filled))&&!found._pending)existingGame=found;
      else duplicateGame=found;
    }
  }

  const estadioRaw=String(item.estadioRaw||'').trim();
  const skipStadiumLookup=squadOnlyCamp&&!casaId;
  const allowFreeStadium=squadOnlyCamp&&(!casaId||!clubHasRegisteredSquad(casaId));
  const matchedStadium=(estadioRaw&&!skipStadiumLookup)?matchStadiumByPastedName(estadioRaw,options('estadios'),queue?.stadiumAliases):null;
  const estadioId=matchedStadium?.id||'';
  const estadioNome=(!estadioId&&allowFreeStadium)?estadioRaw:'';
  const publicoVal=item.publico!=null?item.publico:null;
  const parsedScore=item.parsed?.score||null;

  return {
    data:item.data||'',
    campeonato_id:campId,
    rodada,
    rodadaRaw:item.rodadaRaw||'',
    casa_id:casaId,
    fora_id:foraId,
    casa_nome:casaNome,
    fora_nome:foraNome,
    estadio_id:estadioId,
    estadio_nome:estadioNome,
    estadioRaw,
    publico:publicoVal,
    gols_casa:parsedScore?parsedScore.casa:null,
    gols_fora:parsedScore?parsedScore.fora:null,
    futureGameId:matchedFuture?.id||null,
    temporada:matchedFuture?.temporada||'',
    existingGame,
    duplicateGame
  };
}
function renderGameBatchProgress(container,q,{onJump,onEditSaved,onEditLast,onPrev,onSkip,onDiscard,onClear}){
  if(!container)return;
  if(!q?.items?.length){container.hidden=true;container.innerHTML='';return}
  container.hidden=false;
  const total=q.items.length;
  const current=q.index+1;
  const saved=q.items.filter(it=>it.status==='saved').length;
  const skipped=q.items.filter(it=>it.status==='skipped').length;
  const unsaved=total-saved;
  const percent=Math.round((saved/total)*100);
  const currentItem=q.items[q.index];
  const currentLabel=`${currentItem?.data?date(currentItem.data)+' · ':''}${currentItem?.casaRaw||'Casa'} x ${currentItem?.foraRaw||'Fora'}`;
  const statusLabels={saved:'salvo',skipped:'pulado',pending:'pendente'};
  const lastSavedTarget=getLastSavedBatchTarget(q);
  const lastSavedTitle=lastSavedTarget
    ? `Editar último jogo salvo (${lastSavedTarget.index+1} de ${total}): ${lastSavedTarget.item.savedLabel||`${lastSavedTarget.item.casaRaw||'Casa'} x ${lastSavedTarget.item.foraRaw||'Fora'}`}`
    : '';
  let barHtml='';
  if(total<=60){
    barHtml=`<div class="batch-bar batch-bar-segmented" role="progressbar" aria-label="Progresso da sequência de jogos" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${current}" aria-valuetext="Jogo ${current} de ${total} — ${esc(currentLabel)}">${q.items.map((it,i)=>{
      const isCurrent=i===q.index;
      const cls=isCurrent?'is-current':it.status==='saved'?'is-saved':it.status==='skipped'?'is-skipped':'is-pending';
      const canEditSaved=it.status==='saved'&&hasEditableTrackedGame(it.savedGameId);
      const matchText=(it.status==='saved'&&it.savedLabel)?it.savedLabel:`${it.casaRaw||'Casa'} x ${it.foraRaw||'Fora'}`;
      const label=`${it.data?date(it.data)+' · ':''}${matchText}`;
      const stateText=isCurrent?'atual':canEditSaved?'salvo — clique para editar':statusLabels[it.status];
      return `<button type="button" class="batch-seg ${cls}" data-batch-jump="${i}" title="${i+1} de ${total} · ${esc(label)} (${stateText})" aria-label="Jogo ${i+1} de ${total}: ${esc(label)} (${stateText})" ${it.status==='saved'&&!canEditSaved?'disabled':''}></button>`;
    }).join('')}</div>`;
  }else{
    const savedPct=(saved/total)*100;
    const posPct=(current/total)*100;
    barHtml=`<div class="batch-bar batch-bar-continuous" role="progressbar" aria-label="Progresso da sequência de jogos" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${current}" aria-valuetext="Jogo ${current} de ${total} — ${esc(currentLabel)}"><div class="batch-fill-current" style="width:${posPct.toFixed(2)}%"></div><div class="batch-fill-saved" style="width:${savedPct.toFixed(2)}%"></div></div>`;
  }
  const summaryParts=[`${saved} ${saved===1?'salvo':'salvos'}`];
  if(skipped)summaryParts.push(`${skipped} ${skipped===1?'pulado':'pulados'}`);
  summaryParts.push(`${percent}%`);
  container.innerHTML=`<div class="batch-head"><div class="batch-title"><span class="batch-counter">${current} de ${total}</span><span class="batch-player">${esc(currentLabel)}</span></div><div class="batch-summary">${summaryParts.join(' · ')}</div></div>${barHtml}<div class="batch-actions"><span class="batch-hint">${total<=60?'Verde: salvo (clique para editar) · destaque: atual · ao salvar, avança automaticamente':'Ao salvar cada jogo, avança automaticamente para o próximo'}</span><div class="batch-btns">${lastSavedTarget?`<button type="button" class="secondary batch-edit-last-btn" data-batch-edit-last title="${esc(lastSavedTitle)}">← Editar último jogo</button>`:''}${unsaved>1?'<button type="button" class="secondary" data-batch-prev>Anterior</button><button type="button" class="secondary" data-batch-skip>Pular</button>':''}<button type="button" class="secondary" data-batch-discard>Descartar jogo</button><button type="button" class="secondary" data-batch-clear>Encerrar sequência</button></div></div>`;
  container.querySelectorAll('[data-batch-jump]').forEach(b=>b.onclick=()=>{
    const idx=Number(b.dataset.batchJump);
    if(!Number.isInteger(idx)||idx<0||idx>=total)return;
    if(q.items[idx].status==='saved'){
      if(onEditSaved&&hasEditableTrackedGame(q.items[idx].savedGameId))onEditSaved(idx,b);
    }else if(idx!==q.index){
      onJump(idx);
    }
  });
  container.querySelector('[data-batch-edit-last]')?.addEventListener('click',e=>onEditLast?.(e.currentTarget));
  container.querySelector('[data-batch-prev]')?.addEventListener('click',onPrev);
  container.querySelector('[data-batch-skip]')?.addEventListener('click',onSkip);
  container.querySelector('[data-batch-discard]')?.addEventListener('click',onDiscard);
  container.querySelector('[data-batch-clear]')?.addEventListener('click',onClear);
}
function inferBatchDefaultCampId(games,defaultCampId=''){
  if(!games?.length)return defaultCampId||'';
  const sample=games.slice(0,30);
  const votes=new Map();
  let defaultHits=0, otherHits=0;
  for(const g of sample){
    const probe=resolveBatchGamePrefill(g,{lastCampId:defaultCampId||'',lastRodada:'',clubAliases:{},stadiumAliases:{}});
    if(probe.campeonato_id){
      votes.set(probe.campeonato_id,(votes.get(probe.campeonato_id)||0)+1);
      if(probe.campeonato_id===defaultCampId)defaultHits++;
      else otherHits++;
    }
  }
  if(!votes.size)return defaultCampId||'';
  const ranked=[...votes.entries()].sort((a,b)=>b[1]-a[1]);
  const [topCampId,topCount]=ranked[0];
  if(!defaultCampId)return topCampId;
  if(topCampId!==defaultCampId&&otherHits>=defaultHits&&topCount>=1)return topCampId;
  return defaultCampId;
}
function filterPendingBatchGames(games,{defaultCampId='',defaultRodada=''}={}){
  const effectiveDefaultCampId=inferBatchDefaultCampId(games,defaultCampId);
  const probeQueue={
    lastCampId:effectiveDefaultCampId||'',
    lastRodada:defaultRodada||'',
    clubAliases:{},
    stadiumAliases:readStadiumAliases()
  };
  const pending=[];
  const skippedAlreadyInserted=[];
  for(const g of (games||[])){
    const prefill=resolveBatchGamePrefill(g,probeQueue);
    if(prefill.campeonato_id)probeQueue.lastCampId=prefill.campeonato_id;
    if(prefill.duplicateGame){
      skippedAlreadyInserted.push({game:g,existing:prefill.duplicateGame});
    }else{
      pending.push(g);
    }
  }
  return {pending,skippedAlreadyInserted,inferredCampId:effectiveDefaultCampId||probeQueue.lastCampId};
}
function startLineupBatch(games,{defaultCampId='',defaultRodada='',returnToTab=null,extraNote=''}={}){
  if(!games?.length)return;
  const {pending,skippedAlreadyInserted,inferredCampId}=filterPendingBatchGames(games,{defaultCampId,defaultRodada});
  const skippedCount=skippedAlreadyInserted.length;
  if(!pending.length){
    const baseMsg=games.length===1
      ?'O jogo colado já foi inserido. Nenhum jogo pendente para exibir.'
      :`Todos os ${games.length} jogos colados já foram inseridos. Nenhum jogo pendente para exibir.`;
    const msg=extraNote?`${baseMsg} ${extraNote}`:baseMsg;
    notify(msg);
    const statusEl=content.querySelector('[data-lineup-status]');
    if(statusEl){
      statusEl.textContent=msg;
      statusEl.classList.remove('is-error');
      statusEl.hidden=false;
    }
    window.scrollTo({top:0,behavior:'smooth'});
    return;
  }
  lineupBatchQueue={
    items:pending.map(g=>({
      id:`lbatch-${++lineupBatchSeq}`,
      data:g.data||'',
      casaRaw:g.casaRaw||'',
      foraRaw:g.foraRaw||'',
      estadioRaw:g.estadioRaw||'',
      publico:g.publico??null,
      rodadaRaw:g.rodadaRaw||'',
      parsed:g.parsed,
      status:'pending',
      savedGameId:null,
      savedLabel:''
    })),
    index:0,
    lastCampId:inferredCampId||defaultCampId||'',
    lastRodada:defaultRodada||'',
    lastSavedItemId:null,
    lastSavedGameId:null,
    clubAliases:{},
    stadiumAliases:readStadiumAliases(),
    returnToTab:returnToTab||'realizados'
  };
  edit=null;
  image=null;
  pendingFuturePrefill=null;
  lastInsertedGame=null;
  returnToGameFormAfterEdit=false;
  editingBatchItemIndex=null;
  jogosView='form';
  render();
  const total=lineupBatchQueue.items.length;
  const first=lineupBatchQueue.items[0];
  const skippedNote=skippedCount
    ?` (${skippedCount} ${skippedCount===1?'jogo já inserido ignorado':'jogos já inseridos ignorados'})`
    :'';
  notify(`Sequência iniciada com ${total} ${total===1?'jogo':'jogos'}${skippedNote}! Preenchendo 1 de ${total}: ${first.casaRaw||'Casa'} x ${first.foraRaw||'Fora'}.${extraNote?' '+extraNote:''}`);
  window.scrollTo({top:0,behavior:'smooth'});
}
function saveGameWithLineup(gamePayload,lineupRows,goalRows,{assistRows=[],goalEventRows=[],futureGameId=null,returnToTab=null,batchItemId=null,editIdOverride=null}={}){
  const editId=editIdOverride??(edit||null);
  const wasEdit=Boolean(editId);
  const saveHandle=enqueueBackgroundGameSave({editId,gamePayload,lineupRows,goalRows,assistRows,goalEventRows,futureGameId});
  const savedRefId=saveHandle.tempId;
  const savedSummary=`${gameClubName(gamePayload,'casa')} ${gamePayload.gols_casa} x ${gamePayload.gols_fora} ${gameClubName(gamePayload,'fora')}`;
  const returningToBatch=Boolean(wasEdit&&!batchItemId&&lineupBatchQueue?.items?.length);
  const returningToInsert=Boolean(wasEdit&&!batchItemId&&!returningToBatch&&returnToGameFormAfterEdit);
  edit=null;image=null;pendingFuturePrefill=null;
  returnToGameFormAfterEdit=false;
  editingBatchItemIndex=null;

  if(batchItemId&&lineupBatchQueue?.items?.length){
    const item=lineupBatchQueue.items.find(it=>it.id===batchItemId);
    if(item){
      item.status='saved';
      item.savedGameId=savedRefId;
      item.savedLabel=savedSummary;
    }
    lineupBatchQueue.lastSavedItemId=batchItemId;
    lineupBatchQueue.lastSavedGameId=savedRefId;
    lastInsertedGame={id:savedRefId,label:savedSummary,batchItemId};
    if(gamePayload.campeonato_id)lineupBatchQueue.lastCampId=gamePayload.campeonato_id;
    if(gamePayload.rodada)lineupBatchQueue.lastRodada=gamePayload.rodada;
    const nextIdx=findNextUnsavedGameIndex(lineupBatchQueue,lineupBatchQueue.index);
    if(nextIdx>=0){
      lineupBatchQueue.index=nextIdx;
      jogosView='form';
      const nextItem=lineupBatchQueue.items[nextIdx];
      const total=lineupBatchQueue.items.length;
      render();
      notify(`Partida salva! Abrindo jogo ${nextIdx+1} de ${total}: ${nextItem.casaRaw||'Casa'} x ${nextItem.foraRaw||'Fora'}.`);
      window.scrollTo({top:0,behavior:'smooth'});
      return;
    }
    const savedCount=lineupBatchQueue.items.filter(it=>it.status==='saved').length;
    const targetTab=lineupBatchQueue.returnToTab||returnToTab||'realizados';
    lineupBatchQueue=null;
    lastInsertedGame=null;
    jogosView='list';
    jogosTab=targetTab;
    if(targetTab==='realizados')jogosAutoRound=true;
    render();
    notify(`Sequência concluída! ${savedCount===1?'1 partida foi salva':'Todas as '+savedCount+' partidas foram salvas'} em Jogos Realizados.`);
    window.scrollTo({top:0,behavior:'smooth'});
    return;
  }

  if(returningToBatch){
    const resolvedSavedId=resolveTrackedGameId(savedRefId);
    const editedItem=lineupBatchQueue.items.find(it=>resolveTrackedGameId(it.savedGameId)===resolvedSavedId);
    if(editedItem)editedItem.savedLabel=savedSummary;
    if(lastInsertedGame&&resolveTrackedGameId(lastInsertedGame.id)===resolvedSavedId){
      lastInsertedGame={...lastInsertedGame,id:resolvedSavedId,label:savedSummary};
    }
    jogosView='form';
    const curIdx=lineupBatchQueue.index;
    const curItem=lineupBatchQueue.items[curIdx];
    const total=lineupBatchQueue.items.length;
    render();
    notify(`Partida atualizada (${savedSummary})! Retornando para o jogo ${curIdx+1} de ${total}: ${curItem?.casaRaw||'Casa'} x ${curItem?.foraRaw||'Fora'}.`);
    window.scrollTo({top:0,behavior:'smooth'});
    return;
  }

  if(returningToInsert){
    lastInsertedGame={id:resolveTrackedGameId(savedRefId),label:savedSummary,batchItemId:null};
    jogosView='form';
    render();
    notify(`Partida atualizada (${savedSummary})! Você pode continuar inserindo jogos.`);
    window.scrollTo({top:0,behavior:'smooth'});
    content.querySelector('form [data-key="casa_id"] input[type="text"]')?.focus();
    return;
  }

  if(!wasEdit&&!futureGameId){
    lastInsertedGame={id:savedRefId,label:savedSummary,batchItemId:null};
  }

  if(wasEdit||futureGameId){
    jogosView='list';
    if(returnToTab)jogosTab=returnToTab;
  }
  render();
  notify(wasEdit?'Partida atualizada em Jogos Realizados!':futureGameId?'Partida salva em Jogos Realizados!':'Partida salva!');
  window.scrollTo({top:0,behavior:'smooth'});
  if(!wasEdit&&!futureGameId&&page==='jogos'&&jogosView==='form')content.querySelector('form [data-key="casa_id"] input[type="text"]')?.focus();
}
function openFutureGameForm(futureGame,fromTab='futuros'){
  if(!futureGame)return;
  edit=null;
  image=null;
  lineupBatchQueue=null;
  lastInsertedGame=null;
  returnToGameFormAfterEdit=false;
  editingBatchItemIndex=null;
  initialLineupPasteMode='single';
  pendingFuturePrefill={
    futureGameId:futureGame.id,
    campeonato_id:futureGame.campeonato_id,
    rodada:futureGame.rodada,
    casa_id:futureGame.casa_id||'',
    casa_nome:futureGame.casa_nome||'',
    fora_id:futureGame.fora_id||'',
    fora_nome:futureGame.fora_nome||'',
    temporada:futureGame.temporada,
    data:futureGame.data_estimada?String(futureGame.data_estimada).slice(0,10):'',
    fromTab
  };
  jogosView='form';
  notify('');
  render();
  window.scrollTo({top:0,behavior:'smooth'});
}
function jogos(){
  content.innerHTML='';
  if(jogosView==='form'||edit){renderGameForm();return}
  const filled=gamesWithLineupSet();
  const futureCount=(data.jogos_futuros||[]).filter(j=>!j.adiado).length;
  const postponedCount=postponedItems(filled).length;
  tabs([
    ['realizados','Jogos Realizados'],
    ['futuros',futureCount?`Jogos Futuros (${fmt(futureCount)})`:'Jogos Futuros'],
    ['adiados',postponedCount?`Jogos Adiados (${fmt(postponedCount)})`:'Jogos Adiados']
  ],jogosTab,v=>{
    jogosTab=v;
    selectedGameIds.clear();
    gamePage=1;futurePage=1;postponedPage=1;
    if(v==='realizados'&&!filter.round)jogosAutoRound=true;
    render();
  });
  if(jogosTab==='futuros'){renderFutureGamesTab();return}
  if(jogosTab==='adiados'){renderPostponedGamesTab(filled);return}
  renderRealizedGamesTab(filled);
}
function renderRealizedGamesTab(filled){
  if(jogosAutoRound){
    if((filter.lineup||'with')!=='without'&&(filter.attendance||'all')!=='zero'){
      filter.round=resolveLastLineupRound(filled);
    }
    jogosAutoRound=false;
  }
  const toolbar=document.createElement('div');
  toolbar.className='page-toolbar';
  toolbar.innerHTML='<h2>Partidas realizadas</h2><div class="toolbar-actions"><button type="button" class="secondary" id="batch-lineup-btn">Colar escalações (lote)</button><button type="button" id="new-game-btn">Inserir jogo</button></div>';
  toolbar.querySelector('#batch-lineup-btn').onclick=()=>{edit=null;pendingFuturePrefill=null;lineupBatchQueue=null;lastInsertedGame=null;returnToGameFormAfterEdit=false;editingBatchItemIndex=null;initialLineupPasteMode='batch';jogosView='form';notify('');render();window.scrollTo({top:0,behavior:'smooth'})};
  toolbar.querySelector('#new-game-btn').onclick=()=>{edit=null;pendingFuturePrefill=null;lineupBatchQueue=null;lastInsertedGame=null;returnToGameFormAfterEdit=false;editingBatchItemIndex=null;initialLineupPasteMode='single';jogosView='form';notify('');render();window.scrollTo({top:0,behavior:'smooth'})};
  content.append(toolbar);
  filters({club:true,round:true,lineup:true,attendance:true,roundNav:true});
  const js=filtered();
  const total=js.length;
  const totalAllRounds=filter.round
    ? (()=>{const prevRound=filter.round;filter.round='';const n=filtered().length;filter.round=prevRound;return n})()
    : total;
  const homeGoals=js.reduce((s,j)=>s+(Number(j.gols_casa)||0),0);
  const awayGoals=js.reduce((s,j)=>s+(Number(j.gols_fora)||0),0);
  const homeWins=js.filter(j=>Number(j.gols_casa)>Number(j.gols_fora)).length;
  const awayWins=js.filter(j=>Number(j.gols_fora)>Number(j.gols_casa)).length;
  metrics([
    ['Jogos inseridos',fmt(total),filter.round&&totalAllRounds!==total?{sub:`Na rodada · ${fmt(totalAllRounds)} no total`}:{}],
    ['Gols mandante',fmt(homeGoals),{sub:total?`Média: ${fmt(homeGoals/total,2)} por jogo`:'Média: —'}],
    ['Gols visitante',fmt(awayGoals),{sub:total?`Média: ${fmt(awayGoals/total,2)} por jogo`:'Média: —'}],
    ['% vitórias mandante',total?pct(homeWins*100/total):'—',{sub:total?`${fmt(homeWins)} ${homeWins===1?'vitória':'vitórias'}`:''}],
    ['% vitórias visitante',total?pct(awayWins*100/total):'—',{sub:total?`${fmt(awayWins)} ${awayWins===1?'vitória':'vitórias'}`:''}]
  ]);
  renderGameList();
}
function evaluateFutureStaging(staging){
  const camp=get('campeonatos',staging.campeonato_id);
  const isMisto=camp?.formato==='misto';
  const allowUnregistered=campOnlySquadLineups(camp);
  const countryClubs=matchClubOptions(staging.campeonato_id);
  const candidateClubs=countryClubs.length?countryClubs:options('clubes');
  const clubById=new Map(candidateClubs.map(c=>[c.id,c]));
  const resolveClub=rawName=>{
    const key=normalizePlayerKey(rawName);
    const linkedId=staging.manualLinks[key];
    if(linkedId&&clubById.has(linkedId))return {club:clubById.get(linkedId),linked:true};
    const auto=matchFutureClub(rawName,candidateClubs,camp);
    return auto?{club:auto,linked:false}:{club:null,linked:false};
  };
  const unmatchedMap=new Map();
  const seenBatch=new Map();
  const items=[];
  for(const row of staging.parsedRows){
    const homeRes=resolveClub(row.casaRaw);
    const awayRes=resolveClub(row.foraRaw);
    const homeKey=normalizePlayerKey(row.casaRaw);
    const awayKey=normalizePlayerKey(row.foraRaw);
    if(!homeRes.club){
      const prev=unmatchedMap.get(homeKey)||{key:homeKey,rawName:row.casaRaw,count:0};
      prev.count++;
      unmatchedMap.set(homeKey,prev);
    }
    if(!awayRes.club){
      const prev=unmatchedMap.get(awayKey)||{key:awayKey,rawName:row.foraRaw,count:0};
      prev.count++;
      unmatchedMap.set(awayKey,prev);
    }
    const casaKey=homeRes.club?`id:${homeRes.club.id}`:`nome:${homeKey}`;
    const foraKey=awayRes.club?`id:${awayRes.club.id}`:`nome:${awayKey}`;
    let status='ready', reason='';
    if(!allowUnregistered&&(!homeRes.club||!awayRes.club)){
      status='unmatched';
      const missing=[];
      if(!homeRes.club)missing.push(row.casaRaw);
      if(!awayRes.club)missing.push(row.foraRaw);
      reason=`Clube não reconhecido: ${missing.join(', ')}`;
    }else if(casaKey===foraKey){
      status='same_club';
      reason='Mandante e visitante não podem ser o mesmo clube.';
    }else{
      const dupDb=findDuplicateMatchup({
        campeonato_id:staging.campeonato_id,
        temporada:staging.temporada,
        rodada:row.rodada,
        casa_id:homeRes.club?.id||null,
        casa_nome:homeRes.club?'':row.casaRaw,
        fora_id:awayRes.club?.id||null,
        fora_nome:awayRes.club?'':row.foraRaw
      });
      if(dupDb){
        status='duplicate_db';
        reason=`Já cadastrado em ${dupDb.where} (Rodada ${dupDb.rodada}).`;
      }else{
        const batchKey=isMisto
          ?`${roundKey(row.rodada)}|${casaKey}|${foraKey}`
          :`${casaKey}|${foraKey}`;
        if(seenBatch.has(batchKey)){
          status='duplicate_batch';
          reason=`Duplicado no texto colado (já apareceu na rodada ${seenBatch.get(batchKey)}).`;
        }else{
          seenBatch.set(batchKey,row.rodada);
        }
      }
    }
    items.push({
      ...row,
      casaClub:homeRes.club,
      foraClub:awayRes.club,
      hasUnregistered:Boolean(!homeRes.club||!awayRes.club),
      status,
      reason
    });
  }
  const unmatchedClubs=[...unmatchedMap.values()].sort((a,b)=>b.count-a.count||a.rawName.localeCompare(b.rawName,'pt-BR'));
  const readyItems=items.filter(it=>it.status==='ready');
  const duplicateItems=items.filter(it=>it.status==='duplicate_db'||it.status==='duplicate_batch');
  const sameClubItems=items.filter(it=>it.status==='same_club');
  return {camp,isMisto,allowUnregistered,candidateClubs,items,unmatchedClubs,readyItems,duplicateItems,sameClubItems};
}
function renderFutureGamesTab(){
  const campItems=options('campeonatos');
  const defaultCampId=futureStaging?.campeonato_id||futureFilter.camp||'';
  const defaultSeason=futureStaging?.temporada||(defaultCampId?defaultSeasonForCamp(defaultCampId):'');

  const importPanel=panel(`
    <div class="future-import-head">
      <div>
        <h2>Colar jogos futuros</h2>
        <p>Selecione o campeonato e a temporada, cole os jogos com <strong>Rodada</strong>, <strong>Casa</strong> e <strong>Fora</strong> (um por linha, com ou sem cabeçalho) e clique em Processar.</p>
      </div>
    </div>
    <div class="future-import-meta">
      ${combo('Campeonato','future_import_camp',campItems,defaultCampId,false,'Digite para pesquisar')}
      <label>Temporada<input type="text" id="future-import-season" value="${esc(defaultSeason)}" autocomplete="off" placeholder="Ex.: 2025/2026 ou 2026"></label>
    </div>
    <div class="quick-import future-paste-box">
      <label class="quick-import-label" for="future-paste-input">Lista de jogos (Rodada · Casa · Fora)</label>
      <div class="quick-import-row quick-import-row-multi">
        <textarea id="future-paste-input" rows="5" autocomplete="off" placeholder="Rodada    Casa    Fora&#10;15    Fulham    Brentford&#10;15    Ipswich Town    Newcastle">${esc(futureStaging?.rawText||'')}</textarea>
        <button type="button" class="secondary" id="future-process-btn">Processar jogos</button>
      </div>
    </div>
    <div id="future-staging-slot"></div>
  `);

  const seasonInput=importPanel.querySelector('#future-import-season');
  const pasteEl=importPanel.querySelector('#future-paste-input');
  const processBtn=importPanel.querySelector('#future-process-btn');
  const stagingSlot=importPanel.querySelector('#future-staging-slot');
  let seasonAutoValue=defaultSeason;
  const importCampCombo=bindCombo(importPanel,'future_import_camp',campItems,campId=>{
    if(!campId)return;
    const suggested=defaultSeasonForCamp(campId);
    if(!seasonInput.value.trim()||seasonInput.value.trim()===seasonAutoValue){
      seasonInput.value=suggested;
      seasonAutoValue=suggested;
    }
    if(futureStaging&&futureStaging.campeonato_id!==campId){
      futureStaging={...futureStaging,campeonato_id:campId,temporada:canonicalSeasonKey(seasonInput.value)||suggested,manualLinks:{}};
      renderStaging();
    }
  },false);

  const renderStaging=()=>{
    if(!futureStaging){stagingSlot.innerHTML='';return}
    const evalRes=evaluateFutureStaging(futureStaging);
    const {camp,isMisto,allowUnregistered,candidateClubs,items,unmatchedClubs,readyItems,duplicateItems,sameClubItems}=evalRes;
    const invalidLines=futureStaging.invalidLines||[];
    const canSave=readyItems.length>0&&(allowUnregistered||unmatchedClubs.length===0)&&sameClubItems.length===0;

    const summaryHtml=`
      <div class="future-staging-summary">
        <span class="future-pill"><strong>${fmt(items.length)}</strong> jogos lidos</span>
        <span class="future-pill is-ok"><strong>${fmt(readyItems.length)}</strong> prontos para salvar</span>
        ${unmatchedClubs.length?`<span class="future-pill ${allowUnregistered?'is-warn':'is-error'}"><strong>${fmt(unmatchedClubs.length)}</strong> ${unmatchedClubs.length===1?(allowUnregistered?'clube sem cadastro (usará o nome)':'clube não reconhecido'):(allowUnregistered?'clubes sem cadastro (usarão o nome)':'clubes não reconhecidos')}</span>`:''}
        ${duplicateItems.length?`<span class="future-pill is-warn"><strong>${fmt(duplicateItems.length)}</strong> ${duplicateItems.length===1?'duplicado bloqueado':'duplicados bloqueados'}</span>`:''}
        ${sameClubItems.length?`<span class="future-pill is-error"><strong>${fmt(sameClubItems.length)}</strong> confronto(s) inválido(s)</span>`:''}
        ${invalidLines.length?`<span class="future-pill is-warn"><strong>${fmt(invalidLines.length)}</strong> linha(s) ignorada(s)</span>`:''}
        ${isMisto?'<span class="future-pill">Campeonato Misto · confrontos repetidos permitidos em rodadas diferentes</span>':''}
      </div>
    `;

    const unmatchedHtml=unmatchedClubs.length?`
      <div class="lineup-missing-panel future-unmatched-panel${allowUnregistered?' is-optional':''}">
        <div class="lineup-missing-head">
          <strong>${fmt(unmatchedClubs.length)} ${unmatchedClubs.length===1?'clube não encontrado no cadastro':'clubes não encontrados no cadastro'}${allowUnregistered?' — opcional vincular':' — vincule a um clube cadastrado'}</strong>
          <span>${allowUnregistered?'Se algum clube abaixo já estiver cadastrado com outro nome, vincule-o aqui. Caso não possua cadastro, pode salvar direto usando apenas o nome encontrado.':'Selecione o clube correspondente para cada nome não identificado. O vínculo será aplicado automaticamente a todos os jogos colados com esse nome.'}</span>
        </div>
        <div class="future-unmatched-list">
          ${unmatchedClubs.map((u,idx)=>`
            <div class="future-unmatched-item">
              <div class="future-unmatched-name">
                <strong>${esc(u.rawName)}</strong>
                <span class="lineup-missing-tag">${fmt(u.count)} ${u.count===1?'jogo':'jogos'}</span>
              </div>
              <div class="future-unmatched-picker">
                ${comboBox(`future_link_${idx}`,candidateClubs,'',allowUnregistered,allowUnregistered?'Vincular a clube cadastrado (opcional)…':'Selecione o clube cadastrado…')}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `:'';

    const dupList=[...duplicateItems,...sameClubItems];
    const duplicatesHtml=dupList.length?`
      <div class="future-dup-panel">
        <strong>${fmt(dupList.length)} ${dupList.length===1?'jogo bloqueado':'jogos bloqueados'}</strong>
        <span>${isMisto?'Confrontos duplicados na mesma rodada ou com o mesmo clube em casa e fora não podem ser salvos.':'Em campeonatos que não são do tipo Misto, não é permitido repetir o mesmo confronto (mesmo mandante e visitante) na mesma temporada.'}</span>
        <ul class="future-dup-list">
          ${dupList.slice(0,30).map(it=>`<li><strong>Rodada ${esc(it.rodada)}</strong>: ${esc(it.casaClub?.label||it.casaRaw)} x ${esc(it.foraClub?.label||it.foraRaw)} — ${esc(it.reason)}</li>`).join('')}
          ${dupList.length>30?`<li>… e mais ${fmt(dupList.length-30)} jogo(s) bloqueado(s).</li>`:''}
        </ul>
      </div>
    `:'';

    const invalidHtml=invalidLines.length?`
      <div class="future-dup-panel">
        <strong>${fmt(invalidLines.length)} ${invalidLines.length===1?'linha não reconhecida':'linhas não reconhecidas'}</strong>
        <ul class="future-dup-list">
          ${invalidLines.slice(0,10).map(l=>`<li>Linha ${l.lineNumber}: <code>${esc(l.raw)}</code></li>`).join('')}
          ${invalidLines.length>10?`<li>… e mais ${fmt(invalidLines.length-10)} linha(s).</li>`:''}
        </ul>
      </div>
    `:'';

    const previewRows=items.slice(0,120).map(it=>{
      const statusBadge=it.status==='ready'
        ?(it.hasUnregistered?'<span class="future-status is-info">Pronto · nome livre</span>':'<span class="future-status is-ok">Pronto</span>')
        :it.status==='unmatched'
          ?'<span class="future-status is-error">Vincular clube</span>'
          :it.status==='same_club'
            ?'<span class="future-status is-error">Mesmo clube</span>'
            :`<span class="future-status is-warn" title="${esc(it.reason)}">Duplicado</span>`;
      const homeLabel=it.casaClub
        ?(normalizePlayerKey(it.casaClub.label)!==normalizePlayerKey(it.casaRaw)?`${esc(it.casaClub.label)} <small class="muted-tag">(${esc(it.casaRaw)})</small>`:esc(it.casaClub.label))
        :(allowUnregistered?`${esc(it.casaRaw)} <small class="muted-tag">(sem cadastro)</small>`:`<span class="warn">${esc(it.casaRaw)} ?</span>`);
      const awayLabel=it.foraClub
        ?(normalizePlayerKey(it.foraClub.label)!==normalizePlayerKey(it.foraRaw)?`${esc(it.foraClub.label)} <small class="muted-tag">(${esc(it.foraRaw)})</small>`:esc(it.foraClub.label))
        :(allowUnregistered?`${esc(it.foraRaw)} <small class="muted-tag">(sem cadastro)</small>`:`<span class="warn">${esc(it.foraRaw)} ?</span>`);
      return `<tr><td>${esc(it.rodada)}</td><td class="col-left">${homeLabel}</td><td class="col-left">${awayLabel}</td><td>${statusBadge}</td></tr>`;
    }).join('');

    const blockHint=(!allowUnregistered&&unmatchedClubs.length)
      ?'Vincule todos os clubes não reconhecidos acima para liberar o salvamento.'
      :sameClubItems.length
        ?'Corrija os confrontos onde mandante e visitante ficaram vinculados ao mesmo clube.'
        :readyItems.length===0
          ?'Nenhum jogo novo válido para salvar.'
          :'';

    stagingSlot.innerHTML=`
      <div class="future-staging">
        ${summaryHtml}
        ${unmatchedHtml}
        ${duplicatesHtml}
        ${invalidHtml}
        ${items.length?`
          <details class="future-preview-details" ${items.length<=25?'open':''}>
            <summary>Pré-visualizar jogos identificados (${fmt(items.length)}${items.length>120?' · exibindo os 120 primeiros':''})</summary>
            <div class="scroll future-preview-scroll">
              <table>
                <thead><tr><th>Rodada</th><th class="col-left">Casa</th><th class="col-left">Fora</th><th>Status</th></tr></thead>
                <tbody>${previewRows}</tbody>
              </table>
            </div>
          </details>
        `:''}
        <div class="actions">
          <button type="button" id="future-save-btn" ${canSave?'':'disabled'}>Salvar ${fmt(readyItems.length)} ${readyItems.length===1?'jogo futuro':'jogos futuros'}</button>
          <button type="button" class="secondary" id="future-cancel-staging">Cancelar</button>
          ${blockHint?`<span class="save-block-hint">${esc(blockHint)}</span>`:''}
        </div>
      </div>
    `;

    unmatchedClubs.forEach((u,idx)=>{
      bindCombo(stagingSlot,`future_link_${idx}`,candidateClubs,clubId=>{
        if(!clubId)return;
        futureStaging.manualLinks[u.key]=clubId;
        renderStaging();
      },allowUnregistered,{includeAll:false,autoSelectOnBlur:!allowUnregistered});
    });

    stagingSlot.querySelector('#future-cancel-staging')?.addEventListener('click',()=>{
      futureStaging=null;
      pasteEl.value='';
      renderStaging();
    });

    stagingSlot.querySelector('#future-save-btn')?.addEventListener('click',async()=>{
      if(!canSave||busy)return;
      const saveBtn=stagingSlot.querySelector('#future-save-btn');
      busy=true;
      if(saveBtn){saveBtn.disabled=true;saveBtn.textContent='Salvando…'}
      try{
        const hasFutureNameCols=(data.jogos_futuros||[]).some(j=>Object.prototype.hasOwnProperty.call(j,'casa_nome'));
        const payloads=readyItems.map(it=>{
          const row={
            campeonato_id:futureStaging.campeonato_id,
            temporada:futureStaging.temporada,
            rodada:it.rodada,
            casa_id:it.casaClub?.id||null,
            fora_id:it.foraClub?.id||null,
            adiado:false
          };
          if(hasFutureNameCols||!it.casaClub||!it.foraClub){
            row.casa_nome=it.casaClub?null:it.casaRaw;
            row.fora_nome=it.foraClub?null:it.foraRaw;
          }
          return row;
        });
        const inserted=[];
        for(let i=0;i<payloads.length;i+=100){
          const chunk=payloads.slice(i,i+100);
          const {data:rows,error}=await db.from('jogos_futuros').insert(chunk).select('*');
          if(error)throw error;
          if(rows?.length)inserted.push(...rows);
        }
        data.jogos_futuros=[...(data.jogos_futuros||[]),...inserted];
        scheduleCachePersist(['jogos_futuros']);
        const savedCampId=futureStaging.campeonato_id;
        const savedSeason=futureStaging.temporada;
        const skippedCount=duplicateItems.length;
        futureStaging=null;
        futureFilter={...futureFilter,camp:savedCampId,season:savedSeason,round:''};
        futurePage=1;
        render();
        const skipSuffix=skippedCount?` (${fmt(skippedCount)} ${skippedCount===1?'duplicado ignorado':'duplicados ignorados'})`:'';
        notify(`${fmt(inserted.length)} ${inserted.length===1?'jogo futuro salvo':'jogos futuros salvos'} com sucesso!${skipSuffix}`);
      }catch(e){
        const msg=(isMissingTableError(e)||isMissingColumnError(e))
          ?'Execute os arquivos migration_jogos_futuros_fases.sql e migration_campeonato_temporada_escalacoes.sql no SQL Editor do Supabase antes de salvar jogos futuros.'
          :(e.message||'Não foi possível salvar os jogos futuros.');
        notify(msg,true);
        if(saveBtn?.isConnected){saveBtn.disabled=false;saveBtn.textContent=`Salvar ${fmt(readyItems.length)} ${readyItems.length===1?'jogo futuro':'jogos futuros'}`}
      }finally{busy=false}
    });
  };

  const runParse=()=>{
    const campId=importCampCombo.hidden.value;
    if(!campId||!get('campeonatos',campId)){
      importCampCombo.input.focus();
      return notify('Selecione o campeonato antes de processar os jogos futuros.',true);
    }
    const parsedSeason=parseSeasonInput(seasonInput.value);
    if(!parsedSeason.ok){
      seasonInput.focus();
      return notify(parsedSeason.error,true);
    }
    seasonInput.value=parsedSeason.key;
    const raw=pasteEl.value;
    if(!raw.trim()){
      pasteEl.focus();
      return notify('Cole a lista de jogos futuros no campo de texto antes de processar.',true);
    }
    const {rows,invalidLines}=parseFutureGamesPaste(raw);
    if(!rows.length){
      return notify('Nenhum jogo válido encontrado no texto colado. Use o formato: Rodada    Casa    Fora.',true);
    }
    const prevLinks=futureStaging&&futureStaging.campeonato_id===campId?{...futureStaging.manualLinks}:{};
    futureStaging={
      campeonato_id:campId,
      temporada:parsedSeason.key,
      rawText:raw,
      parsedRows:rows,
      invalidLines,
      manualLinks:prevLinks
    };
    renderStaging();
    const evalNow=evaluateFutureStaging(futureStaging);
    if(evalNow.unmatchedClubs.length){
      notify(`${fmt(rows.length)} jogos lidos. Vincule ${evalNow.unmatchedClubs.length} clube(s) não reconhecido(s) abaixo.`,true);
    }else if(evalNow.duplicateItems.length){
      notify(`${fmt(evalNow.readyItems.length)} prontos para salvar · ${fmt(evalNow.duplicateItems.length)} duplicado(s) bloqueado(s).`,evalNow.readyItems.length===0);
    }else{
      notify(`${fmt(evalNow.readyItems.length)} jogos futuros prontos para salvar!`);
    }
  };
  processBtn.onclick=runParse;
  pasteEl.addEventListener('paste',()=>{setTimeout(()=>{if(pasteEl.value.trim())processBtn.focus()},0)});
  pasteEl.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&pasteEl.value.trim()){
      e.preventDefault();
      runParse();
    }
  });
  seasonInput.addEventListener('change',()=>{
    if(!futureStaging)return;
    const p=parseSeasonInput(seasonInput.value);
    if(p.ok){
      seasonInput.value=p.key;
      futureStaging.temporada=p.key;
      renderStaging();
    }
  });
  renderStaging();

  // Lista de Jogos Futuros cadastrados (não adiados)
  const activeFutures=(data.jogos_futuros||[]).filter(j=>!j.adiado);
  const fToolbar=document.createElement('div');
  fToolbar.className='page-toolbar';
  fToolbar.innerHTML=`<h2>Jogos futuros cadastrados (${fmt(activeFutures.length)})</h2>`;
  content.append(fToolbar);

  const seasons=[...new Set(activeFutures.filter(j=>!futureFilter.camp||j.campeonato_id===futureFilter.camp).map(j=>canonicalSeasonKey(j.temporada)))].sort((a,b)=>(seasonStartYear(b)||0)-(seasonStartYear(a)||0)||b.localeCompare(a,'pt-BR'));
  if(futureFilter.season&&!seasons.includes(futureFilter.season))futureFilter.season='';
  const clubOptions=matchClubOptions(futureFilter.camp);
  if(futureFilter.club&&!clubOptions.some(c=>c.id===futureFilter.club))futureFilter.club='';
  const roundPool=activeFutures.filter(j=>(!futureFilter.camp||j.campeonato_id===futureFilter.camp)&&(!futureFilter.season||canonicalSeasonKey(j.temporada)===futureFilter.season)&&(!futureFilter.club||j.casa_id===futureFilter.club||j.fora_id===futureFilter.club));
  const rounds=roundOptions(roundPool,futureFilter.camp,futureFilter.season);
  if(futureFilter.round&&!rounds.some(r=>r.key===futureFilter.round))futureFilter.round='';
  const rIdx=futureFilter.round?rounds.findIndex(r=>r.key===futureFilter.round):-1;
  const canPrev=rounds.length>0&&(rIdx===-1||rIdx>0);
  const canNext=rounds.length>0&&(rIdx===-1||rIdx<rounds.length-1);

  const filterDiv=document.createElement('div');
  filterDiv.className='filters';
  filterDiv.innerHTML=
    combo('Campeonato','future_f_camp',campItems,futureFilter.camp,true)
    +`<label>Temporada<select id="future-f-season"><option value="">Todas</option>${seasons.map(s=>`<option value="${esc(s)}" ${futureFilter.season===s?'selected':''}>${esc(s)}</option>`).join('')}</select></label>`
    +`<div class="round-filter-group"><label>Rodada<div class="round-nav-row"><button type="button" class="secondary round-nav-btn" id="future-round-prev" ${canPrev?'':'disabled'} title="Rodada anterior">← Anterior</button><select id="future-f-round"><option value="">Todas</option>${rounds.map(r=>`<option value="${esc(r.key)}" ${futureFilter.round===r.key?'selected':''}>${esc(r.label)}</option>`).join('')}</select><button type="button" class="secondary round-nav-btn" id="future-round-next" ${canNext?'':'disabled'} title="Próxima rodada">Próxima →</button></div></label></div>`
    +combo('Clube','future_f_club',clubOptions,futureFilter.club,true)
    +'<button class="secondary" type="button" id="future-clear-filters">Limpar filtros</button>';
  content.append(filterDiv);

  bindCombo(filterDiv,'future_f_camp',campItems,v=>{futureFilter.camp=v;futureFilter.round='';futurePage=1;render()},true);
  bindCombo(filterDiv,'future_f_club',clubOptions,v=>{futureFilter.club=v;futurePage=1;render()},true);
  filterDiv.querySelector('#future-f-season').onchange=e=>{futureFilter.season=e.target.value;futureFilter.round='';futurePage=1;render()};
  filterDiv.querySelector('#future-f-round').onchange=e=>{futureFilter.round=e.target.value;futurePage=1;render()};
  filterDiv.querySelector('#future-round-prev')?.addEventListener('click',()=>{
    if(!rounds.length)return;
    futureFilter.round=rIdx>0?rounds[rIdx-1].key:rounds[rounds.length-1].key;
    futurePage=1;render();
  });
  filterDiv.querySelector('#future-round-next')?.addEventListener('click',()=>{
    if(!rounds.length)return;
    futureFilter.round=rIdx>=0?rounds[Math.min(rounds.length-1,rIdx+1)].key:rounds[0].key;
    futurePage=1;render();
  });
  filterDiv.querySelector('#future-clear-filters').onclick=()=>{futureFilter={camp:'',season:'',round:'',club:''};futurePage=1;render()};

  const filteredFutures=roundPool
    .filter(j=>!futureFilter.round||roundKey(j.rodada)===futureFilter.round)
    .slice()
    .sort((a,b)=>
      name('campeonatos',a.campeonato_id).localeCompare(name('campeonatos',b.campeonato_id),'pt-BR')
      ||(seasonStartYear(b.temporada)||0)-(seasonStartYear(a.temporada)||0)
      ||compareRoundsForCamp(a.rodada,b.rodada,a.campeonato_id,a.temporada)
      ||gameClubName(a,'casa').localeCompare(gameClubName(b,'casa'),'pt-BR')
    );

  const {pages,current,start,end}=gamePageWindow(filteredFutures.length,futurePage);futurePage=current;
  const rows=filteredFutures.slice(start,end).map(j=>[
    esc(name('campeonatos',j.campeonato_id)),
    esc(canonicalSeasonKey(j.temporada)),
    esc(j.rodada),
    esc(gameClubName(j,'casa')),
    esc(gameClubName(j,'fora')),
    `<label class="table-check" title="Marcar jogo como adiado"><input type="checkbox" data-postpone-future="${esc(j.id)}"></label>`,
    `<button type="button" data-realize-future="${esc(j.id)}">Informar jogo</button> <button type="button" class="secondary" data-delete-future="${esc(j.id)}">Excluir</button>`
  ]);
  const listPanel=table(['Campeonato','Temporada','Rodada','Casa','Fora','Adiado','Ações'],rows);
  listPanel.id='future-game-list';
  listPanel.querySelectorAll('[data-postpone-future]').forEach(cb=>{
    cb.onchange=()=>toggleGamePostponed('jogos_futuros',cb.dataset.postponeFuture,cb.checked);
  });
  listPanel.querySelectorAll('[data-realize-future]').forEach(b=>{
    b.onclick=()=>openFutureGameForm(get('jogos_futuros',b.dataset.realizeFuture),'futuros');
  });
  listPanel.querySelectorAll('[data-delete-future]').forEach(b=>{
    b.onclick=()=>remove('jogos_futuros',b.dataset.deleteFuture);
  });
  const nav=document.createElement('div');nav.className='pagination';nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Paginação de jogos futuros');
  nav.innerHTML=`<span class="pagination-summary" role="status">Mostrando ${fmt(filteredFutures.length?start+1:0)}–${fmt(end)} de ${fmt(filteredFutures.length)} jogos futuros</span><div class="pagination-controls"><button type="button" class="secondary" data-step="first" ${current===1?'disabled':''}>Primeira</button><button type="button" class="secondary" data-step="prev" ${current===1?'disabled':''}>Anterior</button><span class="page-indicator">Página ${fmt(current)} de ${fmt(pages)}</span><button type="button" class="secondary" data-step="next" ${current===pages?'disabled':''}>Próxima</button><button type="button" class="secondary" data-step="last" ${current===pages?'disabled':''}>Última</button></div>`;
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{futurePage=({first:1,prev:current-1,next:current+1,last:pages})[b.dataset.step];render()});
  listPanel.append(nav);
}
function renderPostponedGamesTab(filled){
  const allPostponed=postponedItems(filled);
  const today=todayIso();
  const overdueCount=allPostponed.filter(it=>it.data_estimada&&it.data_estimada<today).length;
  const toolbar=document.createElement('div');
  toolbar.className='page-toolbar';
  toolbar.innerHTML=`<div><h2>Jogos adiados (${fmt(allPostponed.length)})</h2><p style="margin:4px 0 0">Informe a <strong>data estimada</strong> para cada jogo adiado. Quando o dia passar sem o jogo ser preenchido, o site gerará uma notificação automática.${overdueCount?` <strong class="postponed-overdue-summary">${fmt(overdueCount)} ${overdueCount===1?'jogo já passou da data estimada':'jogos já passaram da data estimada'}.</strong>`:''}</p></div>`;
  content.append(toolbar);

  const campItems=options('campeonatos');
  const seasons=[...new Set(allPostponed.filter(it=>!postponedFilter.camp||it.campeonato_id===postponedFilter.camp).map(it=>it.temporada))].sort((a,b)=>(seasonStartYear(b)||0)-(seasonStartYear(a)||0)||b.localeCompare(a,'pt-BR'));
  if(postponedFilter.season&&!seasons.includes(postponedFilter.season))postponedFilter.season='';
  const clubOptions=matchClubOptions(postponedFilter.camp);
  if(postponedFilter.club&&!clubOptions.some(c=>c.id===postponedFilter.club))postponedFilter.club='';

  const filterDiv=document.createElement('div');
  filterDiv.className='filters';
  filterDiv.innerHTML=
    combo('Campeonato','postponed_f_camp',campItems,postponedFilter.camp,true)
    +`<label>Temporada<select id="postponed-f-season"><option value="">Todas</option>${seasons.map(s=>`<option value="${esc(s)}" ${postponedFilter.season===s?'selected':''}>${esc(s)}</option>`).join('')}</select></label>`
    +combo('Clube','postponed_f_club',clubOptions,postponedFilter.club,true)
    +'<button class="secondary" type="button" id="postponed-clear-filters">Limpar filtros</button>';
  content.append(filterDiv);

  bindCombo(filterDiv,'postponed_f_camp',campItems,v=>{postponedFilter.camp=v;postponedPage=1;render()},true);
  bindCombo(filterDiv,'postponed_f_club',clubOptions,v=>{postponedFilter.club=v;postponedPage=1;render()},true);
  filterDiv.querySelector('#postponed-f-season').onchange=e=>{postponedFilter.season=e.target.value;postponedPage=1;render()};
  filterDiv.querySelector('#postponed-clear-filters').onclick=()=>{postponedFilter={camp:'',season:'',club:''};postponedPage=1;render()};

  const list=allPostponed
    .filter(it=>(!postponedFilter.camp||it.campeonato_id===postponedFilter.camp)&&(!postponedFilter.season||it.temporada===postponedFilter.season)&&(!postponedFilter.club||it.casa_id===postponedFilter.club||it.fora_id===postponedFilter.club))
    .slice()
    .sort((a,b)=>
      name('campeonatos',a.campeonato_id).localeCompare(name('campeonatos',b.campeonato_id),'pt-BR')
      ||(seasonStartYear(b.temporada)||0)-(seasonStartYear(a.temporada)||0)
      ||compareRoundsForCamp(a.rodada,b.rodada,a.campeonato_id,a.temporada)
      ||gameClubName(a,'casa').localeCompare(gameClubName(b,'casa'),'pt-BR')
    );

  const {pages,current,start,end}=gamePageWindow(list.length,postponedPage);postponedPage=current;
  const rows=list.slice(start,end).map(it=>{
    const est=it.data_estimada||'';
    const isOverdue=Boolean(est&&est<today);
    const matchTitle=`${gameClubName(it,'casa')} x ${gameClubName(it,'fora')}`;
    const origDateNote=it.data&&it.data!==est?`<small class="postponed-orig-date">Original: ${date(it.data)}</small>`:'';
    const overduePill=isOverdue?`<span class="postponed-overdue-pill" title="Data estimada (${date(est)}) já passou e o jogo ainda não foi preenchido">Ocorreu · pendente</span>`:'';
    const dateCell=`<div class="postponed-date-cell"><div class="postponed-date-row"><input type="date" class="postponed-date-input${isOverdue?' is-overdue':''}" value="${esc(est)}" data-postponed-date-source="${esc(it.source)}" data-postponed-date-id="${esc(it.id)}" aria-label="Data estimada para ${esc(matchTitle)}">${est?`<button type="button" class="secondary postponed-date-clear" data-clear-postponed-date-source="${esc(it.source)}" data-clear-postponed-date-id="${esc(it.id)}" title="Remover data estimada" aria-label="Remover data estimada">×</button>`:''}</div>${overduePill}${origDateNote}</div>`;
    return [
      esc(name('campeonatos',it.campeonato_id)),
      esc(it.temporada||'—'),
      esc(it.rodada),
      esc(gameClubName(it,'casa')),
      esc(gameClubName(it,'fora')),
      dateCell,
      `<label class="table-check" title="Desmarcar para retornar o jogo à rodada"><input type="checkbox" checked data-unpostpone-source="${esc(it.source)}" data-unpostpone-id="${esc(it.id)}"></label>`,
      `<button type="button" data-realize-postponed-source="${esc(it.source)}" data-realize-postponed-id="${esc(it.id)}">Informar escalação</button> <button type="button" class="secondary" data-delete-postponed-source="${esc(it.source)}" data-delete-postponed-id="${esc(it.id)}">Excluir</button>`
    ];
  });
  const listPanel=table(['Campeonato','Temporada','Rodada','Casa','Fora','Data estimada','Adiado','Ações'],rows);
  listPanel.id='postponed-game-list';
  listPanel.querySelectorAll('[data-postponed-date-id]').forEach(inp=>{
    inp.onchange=()=>{
      updatePostponedEstimatedDate(inp.dataset.postponedDateSource,inp.dataset.postponedDateId,inp.value);
    };
  });
  listPanel.querySelectorAll('[data-clear-postponed-date-id]').forEach(btn=>{
    btn.onclick=()=>{
      updatePostponedEstimatedDate(btn.dataset.clearPostponedDateSource,btn.dataset.clearPostponedDateId,'');
    };
  });
  listPanel.querySelectorAll('[data-unpostpone-id]').forEach(cb=>{
    cb.onchange=()=>toggleGamePostponed(cb.dataset.unpostponeSource,cb.dataset.unpostponeId,cb.checked);
  });
  listPanel.querySelectorAll('[data-realize-postponed-id]').forEach(b=>{
    b.onclick=()=>{
      const src=b.dataset.realizePostponedSource, id=b.dataset.realizePostponedId;
      if(src==='jogos_futuros'){
        openFutureGameForm(get('jogos_futuros',id),'adiados');
      }else{
        edit=id;jogosView='form';returnToGameFormAfterEdit=false;editingBatchItemIndex=null;notify('');render();window.scrollTo({top:0,behavior:'smooth'});
      }
    };
  });
  listPanel.querySelectorAll('[data-delete-postponed-id]').forEach(b=>{
    b.onclick=()=>remove(b.dataset.deletePostponedSource,b.dataset.deletePostponedId);
  });
  const nav=document.createElement('div');nav.className='pagination';nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Paginação de jogos adiados');
  nav.innerHTML=`<span class="pagination-summary" role="status">Mostrando ${fmt(list.length?start+1:0)}–${fmt(end)} de ${fmt(list.length)} jogos adiados</span><div class="pagination-controls"><button type="button" class="secondary" data-step="first" ${current===1?'disabled':''}>Primeira</button><button type="button" class="secondary" data-step="prev" ${current===1?'disabled':''}>Anterior</button><span class="page-indicator">Página ${fmt(current)} de ${fmt(pages)}</span><button type="button" class="secondary" data-step="next" ${current===pages?'disabled':''}>Próxima</button><button type="button" class="secondary" data-step="last" ${current===pages?'disabled':''}>Última</button></div>`;
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{postponedPage=({first:1,prev:current-1,next:current+1,last:pages})[b.dataset.step];render()});
  listPanel.append(nav);
}
function renderGameForm(){
  const pins=readPins();
  const defaultDate=pins.data||new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  const restored=pendingGameRestore;
  pendingGameRestore=null;
  const pasteModeInit=initialLineupPasteMode==='batch'?'batch':'single';
  initialLineupPasteMode='single';
  const activeBatch=(!edit&&!restored&&lineupBatchQueue?.items?.length)?lineupBatchQueue:null;
  const activeBatchItem=activeBatch?activeBatch.items[activeBatch.index]:null;
  const batchPrefill=activeBatchItem?resolveBatchGamePrefill(activeBatchItem,activeBatch):null;
  const isBatchMode=Boolean(activeBatchItem);
  const activeEditId=edit||batchPrefill?.existingGame?.id||null;
  const futurePrefill=(!edit&&!restored&&!isBatchMode)?pendingFuturePrefill:null;
  pendingFuturePrefill=null;
  const activeFutureGameId=futurePrefill?.futureGameId||batchPrefill?.futureGameId||null;
  const activeTemporada=futurePrefill?.temporada||batchPrefill?.temporada||'';
  const returnToTab=futurePrefill?.fromTab||(isBatchMode?activeBatch.returnToTab:null)||null;
  const editedGameObj=get('jogos',edit);
  const x=restored?.gamePayload
    || (editedGameObj?(editedGameObj.adiado&&editedGameObj.data_estimada?{...editedGameObj,data:String(editedGameObj.data_estimada).slice(0,10)}:editedGameObj):null)
    || (batchPrefill?.existingGame?{...batchPrefill.existingGame,data:batchPrefill.data||batchPrefill.existingGame.data,estadio_id:batchPrefill.estadio_id||batchPrefill.existingGame.estadio_id,estadio_nome:(batchPrefill.estadio_id||batchPrefill.existingGame.estadio_id)?null:(batchPrefill.estadio_nome||batchPrefill.existingGame.estadio_nome||''),publico:batchPrefill.publico!=null?batchPrefill.publico:batchPrefill.existingGame.publico,gols_casa:batchPrefill.existingGame.gols_casa!=null?batchPrefill.existingGame.gols_casa:batchPrefill.gols_casa,gols_fora:batchPrefill.existingGame.gols_fora!=null?batchPrefill.existingGame.gols_fora:batchPrefill.gols_fora}:null)
    || (batchPrefill?{campeonato_id:batchPrefill.campeonato_id,rodada:batchPrefill.rodada,casa_id:batchPrefill.casa_id,fora_id:batchPrefill.fora_id,casa_nome:batchPrefill.casa_nome,fora_nome:batchPrefill.fora_nome,estadio_id:batchPrefill.estadio_id,estadio_nome:batchPrefill.estadio_nome,publico:batchPrefill.publico,gols_casa:batchPrefill.gols_casa,gols_fora:batchPrefill.gols_fora,data:batchPrefill.data||defaultDate}:null)
    || (futurePrefill?{campeonato_id:futurePrefill.campeonato_id,rodada:futurePrefill.rodada,casa_id:futurePrefill.casa_id,casa_nome:futurePrefill.casa_nome,fora_id:futurePrefill.fora_id,fora_nome:futurePrefill.fora_nome,data:futurePrefill.data||defaultDate}:null)
    || {campeonato_id:pins.campeonato_id||(pasteModeInit==='batch'?filter.camp:''),rodada:pins.rodada,data:defaultDate};
  const lineup=buildInitialLineupState(activeEditId,x.casa_id,x.fora_id,x,restored);
  const returningToBatchEdit=Boolean(edit&&lineupBatchQueue?.items?.length);
  const returningToSingleInsert=Boolean(edit&&!returningToBatchEdit&&returnToGameFormAfterEdit);
  const exitToGames=()=>{
    if(isBatchMode){
      const remaining=activeBatch.items.filter(it=>it.status!=='saved').length;
      if(remaining>0&&!confirm(`Há ${remaining} ${remaining===1?'partida restante':'partidas restantes'} na sequência de escalações. Deseja encerrar a sequência e voltar para Jogos?`))return;
      lineupBatchQueue=null;
      lastInsertedGame=null;
    }else if(returningToBatchEdit||returningToSingleInsert){
      edit=null;pendingFuturePrefill=null;returnToGameFormAfterEdit=false;editingBatchItemIndex=null;jogosView='form';notify('');render();return;
    }
    edit=null;pendingFuturePrefill=null;lastInsertedGame=null;returnToGameFormAfterEdit=false;editingBatchItemIndex=null;jogosView='list';if(returnToTab)jogosTab=returnToTab;notify('');render();
  };
  const toolbar=document.createElement('div');
  toolbar.className='page-toolbar';
  const formHeading=edit
    ? 'Editar jogo'
    : isBatchMode
      ? `${activeEditId?'Atualizar':'Inserir'} jogo · ${activeBatch.index+1} de ${activeBatch.items.length}`
      : activeFutureGameId
        ? 'Registrar jogo'
        : 'Inserir jogo';
  const backLabel=returningToBatchEdit
    ? '← Voltar para sequência'
    : returningToSingleInsert
      ? '← Voltar para inserção'
      : '← Voltar para jogos';
  const showSingleLastEditBtn=Boolean(!edit&&!isBatchMode&&!activeFutureGameId&&lastInsertedGame&&hasEditableTrackedGame(lastInsertedGame.id));
  toolbar.innerHTML=`<h2>${esc(formHeading)}</h2><div class="toolbar-actions">${showSingleLastEditBtn?`<button type="button" class="secondary batch-edit-last-btn" id="edit-last-game" title="Editar último jogo inserido: ${esc(lastInsertedGame.label)}">← Editar último jogo</button>`:''}<button type="button" class="secondary" id="back-to-games">${backLabel}</button></div>`;
  toolbar.querySelector('#back-to-games').onclick=exitToGames;
  toolbar.querySelector('#edit-last-game')?.addEventListener('click',e=>{
    openRecentGameForEdit(lastInsertedGame.id,{triggerBtn:e.currentTarget});
  });
  content.append(toolbar);
  if(returningToBatchEdit||returningToSingleInsert){
    const editCtx=document.createElement('div');
    editCtx.className='context-bar';
    const gameSummary=`${gameClubName(x,'casa')} ${x.gols_casa??''} x ${x.gols_fora??''} ${gameClubName(x,'fora')}${x.data?` · ${date(x.data)}`:''}${x.rodada?` · Rodada ${x.rodada}`:''}`;
    if(returningToBatchEdit){
      const matchedIdx=Number.isInteger(editingBatchItemIndex)
        ? editingBatchItemIndex
        : lineupBatchQueue.items.findIndex(it=>resolveTrackedGameId(it.savedGameId)===edit);
      const badgeText=matchedIdx>=0?`Editando jogo ${matchedIdx+1} de ${lineupBatchQueue.items.length}`:'Editando jogo salvo';
      const curItem=lineupBatchQueue.items[lineupBatchQueue.index];
      const curLabel=`${curItem?.casaRaw||'Casa'} x ${curItem?.foraRaw||'Fora'}`;
      editCtx.innerHTML=`<span class="context-badge">${esc(badgeText)}</span><span>${esc(gameSummary)} — salve as alterações ou volte para retomar o jogo <strong>${lineupBatchQueue.index+1} de ${lineupBatchQueue.items.length}</strong> (${esc(curLabel)}).</span>`;
    }else{
      editCtx.innerHTML=`<span class="context-badge">Editando último jogo inserido</span><span>${esc(gameSummary)} — salve as alterações ou volte para continuar inserindo jogos.</span>`;
    }
    content.append(editCtx);
  }
  if(isBatchMode){
    const batchBar=document.createElement('div');
    batchBar.className='batch-progress game-batch-progress';
    batchBar.id='game-batch-progress';
    renderGameBatchProgress(batchBar,activeBatch,{
      onJump:idx=>{activeBatch.index=idx;notify('');render();window.scrollTo({top:0,behavior:'smooth'})},
      onEditSaved:(idx,btn)=>{
        const targetItem=activeBatch.items[idx];
        if(targetItem?.savedGameId)openRecentGameForEdit(targetItem.savedGameId,{triggerBtn:btn,batchItemIndex:idx});
      },
      onEditLast:btn=>{
        const target=getLastSavedBatchTarget(activeBatch);
        if(target?.item?.savedGameId)openRecentGameForEdit(target.item.savedGameId,{triggerBtn:btn,batchItemIndex:target.index});
      },
      onPrev:()=>{
        const prevIdx=findPrevUnsavedGameIndex(activeBatch,activeBatch.index);
        if(prevIdx>=0){activeBatch.index=prevIdx;notify('');render();window.scrollTo({top:0,behavior:'smooth'})}
      },
      onSkip:()=>{
        activeBatchItem.status='skipped';
        const nextIdx=findNextUnsavedGameIndex(activeBatch,activeBatch.index);
        if(nextIdx>=0&&nextIdx!==activeBatch.index){
          activeBatch.index=nextIdx;
          const nextItem=activeBatch.items[nextIdx];
          render();
          notify(`Jogo pulado. Abrindo ${nextIdx+1} de ${activeBatch.items.length}: ${nextItem.casaRaw||'Casa'} x ${nextItem.foraRaw||'Fora'}.`);
          window.scrollTo({top:0,behavior:'smooth'});
        }else{
          notify('Este é o único jogo restante na sequência. Salve, descarte ou encerre a sequência.');
        }
      },
      onDiscard:()=>{
        const label=`${activeBatchItem.casaRaw||'Casa'} x ${activeBatchItem.foraRaw||'Fora'}`;
        if(!confirm(`Descartar "${label}" da sequência sem salvar?`))return;
        activeBatch.items.splice(activeBatch.index,1);
        const remainingUnsaved=activeBatch.items.findIndex(it=>it.status!=='saved');
        if(!activeBatch.items.length||remainingUnsaved<0){
          const savedCount=activeBatch.items.filter(it=>it.status==='saved').length;
          const targetTab=activeBatch.returnToTab||'realizados';
          lineupBatchQueue=null;
          jogosView='list';
          jogosTab=targetTab;
          if(targetTab==='realizados')jogosAutoRound=true;
          render();
          notify(savedCount?`Sequência encerrada (${savedCount} ${savedCount===1?'partida salva':'partidas salvas'}).`:'Sequência encerrada.');
          window.scrollTo({top:0,behavior:'smooth'});
          return;
        }
        const nextIdx=findNextUnsavedGameIndex(activeBatch,Math.min(activeBatch.index-1,activeBatch.items.length-1));
        activeBatch.index=nextIdx>=0?nextIdx:remainingUnsaved;
        render();
        notify(`"${label}" descartado da sequência.`);
        window.scrollTo({top:0,behavior:'smooth'});
      },
      onClear:exitToGames
    });
    content.append(batchBar);
    if(batchPrefill?.duplicateGame){
      const dup=batchPrefill.duplicateGame;
      const warnBar=document.createElement('div');
      warnBar.className='batch-dup-warning';
      warnBar.setAttribute('role','alert');
      warnBar.innerHTML=`<strong>Partida já cadastrada com escalação:</strong> ${esc(gameClubName(dup,'casa'))} ${esc(dup.gols_casa)} x ${esc(dup.gols_fora)} ${esc(gameClubName(dup,'fora'))} (${esc(date(dup.data))} · Rodada ${esc(dup.rodada)}). Use <strong>Pular</strong> ou <strong>Descartar jogo</strong> acima se não precisar cadastrá-la novamente.`;
      content.append(warnBar);
    }else if(batchPrefill?.existingGame){
      const ex=batchPrefill.existingGame;
      const ctx=document.createElement('div');
      ctx.className='context-bar';
      ctx.innerHTML=`<span class="context-badge">${esc(gameClubName(ex,'casa'))} x ${esc(gameClubName(ex,'fora'))}</span><span>Partida já existente sem escalação (Rodada ${esc(ex.rodada)}) — revise os dados e salve para completar a escalação.</span>`;
      content.append(ctx);
    }
  }
  if(activeFutureGameId){
    const ctx=document.createElement('div');
    ctx.className='context-bar';
    ctx.innerHTML=`<span class="context-badge">${esc(gameClubName(x,'casa'))} x ${esc(gameClubName(x,'fora'))}</span><span>${esc(name('campeonatos',x.campeonato_id))}${activeTemporada?` · ${esc(canonicalSeasonKey(activeTemporada))}`:''} · Rodada ${esc(x.rodada)} — informe os dados e a escalação para mover automaticamente para <strong>Jogos Realizados</strong>.</span>`;
    content.append(ctx);
  }

  const form=document.createElement('form');
  form.noValidate=true;
  const usePins=!activeEditId;
  const othersLeftInBatch=isBatchMode?activeBatch.items.filter((it,idx)=>idx!==activeBatch.index&&it.status!=='saved').length:0;
  const submitLabel=isBatchMode
    ?(othersLeftInBatch>0?'Salvar e próximo jogo':'Salvar e concluir')
    :(returningToBatchEdit||returningToSingleInsert?'Salvar alterações':'Salvar jogo');
  const cancelLabel=isBatchMode
    ?'Encerrar sequência'
    :returningToBatchEdit
      ?'Voltar para sequência'
      :returningToSingleInsert
        ?'Voltar para inserção'
        :'Cancelar';
  const showModeToggle=!edit&&!isBatchMode;
  const initialMode=showModeToggle?pasteModeInit:'single';
  const pasteBoxMarkup=`
      <div class="quick-import-row quick-import-row-multi">
        <textarea id="lineup-paste" rows="${initialMode==='batch'?6:4}" data-lineup-paste autocomplete="off" placeholder="Cole as linhas da escalação aqui (uma por linha)&#10;Ex.: AS Roma&#9;Casa&#9;3-4-2-1&#9;Titular&#9;99&#9;Svilar&#9;Não&#9;https://..."></textarea>
        <button type="button" class="secondary" data-process-lineup>Processar escalação</button>
      </div>`;
  const lineupImportMarkup=isBatchMode
    ? `<div class="panel lineup-import-panel lineup-import-panel-compact">
        <div class="lineup-import-status" data-lineup-status hidden></div>
        <div class="lineup-missing-panel" data-lineup-missing hidden></div>
        <div class="lineup-shirt-changes-panel" data-lineup-shirt-changes hidden></div>
        <details class="lineup-reimport-details">
          <summary>Colar ou substituir escalação manualmente para este jogo</summary>
          <div class="lineup-reimport-body">${pasteBoxMarkup}</div>
        </details>
      </div>`
    : `<div class="panel lineup-import-panel">
        <div class="lineup-import-head">
          <div>
            <h3 data-lineup-title>Colar escalação da partida</h3>
            <p data-lineup-desc>Cole as linhas com clube, lado (Casa/Fora), formação, função (Titular, Reserva, Técnico), camisa, nome e substituição. Jogadores são identificados automaticamente pela <strong>camisa + nome</strong> compatíveis ou por um <strong>vínculo salvo</strong>.</p>
          </div>
          ${showModeToggle?`<div class="lineup-mode-switch" role="tablist" aria-label="Modo de colagem de escalação">
            <button type="button" role="tab" class="lineup-mode-btn${initialMode==='single'?' active':''}" data-lineup-mode="single" aria-selected="${initialMode==='single'}">Somente este jogo</button>
            <button type="button" role="tab" class="lineup-mode-btn${initialMode==='batch'?' active':''}" data-lineup-mode="batch" aria-selected="${initialMode==='batch'}">Todos os jogos (em sequência)</button>
          </div>`:''}
        </div>
        ${pasteBoxMarkup}
        <div class="lineup-import-status" data-lineup-status hidden></div>
        <div class="lineup-missing-panel" data-lineup-missing hidden></div>
        <div class="lineup-shirt-changes-panel" data-lineup-shirt-changes hidden></div>
      </div>`;
  form.innerHTML=`
    <datalist id="formations-list">${FORMATIONS.map(fm=>`<option value="${fm}">`).join('')}</datalist>
    <datalist id="phases-list"></datalist>
    <div class="panel">
      <div class="formgrid">
        ${usePins?pinField(field('Data','data',x.data||defaultDate,'date'),'data'):field('Data','data',x.data||defaultDate,'date')}
        ${usePins?pinField(combo('Campeonato','campeonato_id',options('campeonatos'),x.campeonato_id),'campeonato_id'):combo('Campeonato','campeonato_id',options('campeonatos'),x.campeonato_id)}
        ${usePins?pinField(field('Rodada','rodada',x.rodada,'text','list="phases-list"'),'rodada'):field('Rodada','rodada',x.rodada,'text','list="phases-list"')}
        ${combo('Casa','casa_id',gameClubOptions(x.campeonato_id,x.fora_id,x.rodada,x.data,activeEditId),x.casa_id)}
        ${field('Gols casa','gols_casa',x.gols_casa??'','number','min="0" step="1"')}
        ${field('Gols fora','gols_fora',x.gols_fora??'','number','min="0" step="1"')}
        ${combo('Fora','fora_id',gameClubOptions(x.campeonato_id,x.casa_id,x.rodada,x.data,activeEditId),x.fora_id)}
        <div class="stadium-field"><button type="button" class="stadium-add" data-new-stadium>+ Cadastrar</button>${combo('Estádio','estadio_id',options('estadios'),x.estadio_id)}<small class="pasted-stadium-hint" data-pasted-stadium-hint hidden></small></div>
        ${field('Público','publico',x.portoes_fechados?'0':(x.publico==null?'':fmt(x.publico)),'text','inputmode="numeric" autocomplete="off" placeholder="Opcional" pattern="[0-9.]+"',false)}
        <label class="closed-gates-check" style="display:inline-flex;align-items:center;gap:8px;min-height:42px;white-space:nowrap;cursor:pointer" title="Partida sem entrada de torcedores (não entra na taxa de ocupação média)"><input type="checkbox" name="portoes_fechados" style="width:16px;height:16px;min-height:0;padding:0;margin:0;flex-shrink:0" ${x.portoes_fechados?'checked':''}><span>Portões fechados</span></label>
      </div>
      <div class="positions-row" id="positions-row">
        <label>Posição do mandante<input name="posicao_casa" type="number" min="1" step="1" value="${esc(x.posicao_casa??'')}" placeholder="Ex.: 4"></label>
        <label>Posição do visitante<input name="posicao_fora" type="number" min="1" step="1" value="${esc(x.posicao_fora??'')}" placeholder="Ex.: 12"></label>
      </div>
      <div class="position-conflict-inline" id="position-conflict-inline" role="alert" hidden></div>
      <div class="result"><span>Vencedor: <strong id="winner">—</strong></span><span>Capacidade: <strong id="capacity">—</strong></span><span>Tx. ocupação: <strong id="occupation">—</strong></span></div>
    </div>
    ${lineupImportMarkup}
    <div class="lineup-grid">
      <section class="team-panel" data-side="casa"></section>
      <section class="team-panel" data-side="fora"></section>
    </div>
    <div class="actions"><button type="submit" title="${esc(submitLabel)} (Ctrl+Enter)">${esc(submitLabel)} <kbd class="kbd-hint">Ctrl+Enter</kbd></button><button type="button" class="secondary" data-cancel>${esc(cancelLabel)}</button><span class="save-block-hint" data-missing-save-hint hidden></span></div>
  `;
  content.append(form);

  const f=form;
  const publicInput=f.elements.namedItem('publico');
  const closedGatesInput=f.elements.namedItem('portoes_fechados');
  let lastOpenPublicoValue=x.portoes_fechados?'':(x.publico!=null&&Number(x.publico)>0?fmt(x.publico):'');
  const syncClosedGatesUI=(focusPublico=false)=>{
    const closed=Boolean(closedGatesInput.checked);
    if(closed){
      if(publicInput.value.trim()&&publicInput.value.trim()!=='0')lastOpenPublicoValue=publicInput.value;
      publicInput.value='0';
      publicInput.setCustomValidity('');
      publicInput.disabled=true;
    }else{
      publicInput.disabled=false;
      if(publicInput.value.trim()==='0'){
        publicInput.value=lastOpenPublicoValue||'';
        formatAttendanceInput(publicInput);
      }
      if(focusPublico)publicInput.focus();
    }
    preview();
  };
  publicInput.addEventListener('input',()=>{
    formatAttendanceInput(publicInput);
    if(!closedGatesInput.checked)lastOpenPublicoValue=publicInput.value;
  });
  closedGatesInput.addEventListener('change',()=>syncClosedGatesUI(true));
  const values=()=>{
    const v=Object.fromEntries(new FormData(f));
    v.portoes_fechados=Boolean(closedGatesInput.checked);
    v.publico=v.portoes_fechados?'0':String(v.publico??'').replace(/\./g,'');
    return v;
  };
  const capacity=v=>{
    if(!v.estadio_id)return null;
    return activeEditId&&x.estadio_id===v.estadio_id?x.capacidade:get('estadios',v.estadio_id)?.capacidade;
  };
  const sideScore=side=>{
    const raw=f.elements.namedItem(side==='casa'?'gols_casa':'gols_fora').value;
    if(raw==='')return 0;
    const n=Number(raw);
    return Number.isInteger(n)&&n>0?n:0;
  };
  const areSideGoalsComplete=side=>{
    const st=lineup[side];
    const score=sideScore(side);
    const own=Math.max(0,Number.isInteger(st.ownGoals)?st.ownGoals:0);
    if(score<=0||own>score)return false;
    const target=score-own;
    if(target===0)return true;
    return st.goals.length===target&&st.goals.every(g=>Boolean(g.autor_id));
  };
  function preview(){
    const v=values(),cap=capacity(v),closed=Boolean(v.portoes_fechados),manual=activeEditId?get('jogos',activeEditId)?.ocupacao_manual:null,occ=closed?null:(manual!=null?Number(manual):v.publico!==''&&cap?Number(v.publico)*100/cap:null);
    $('#capacity').textContent=cap?fmt(cap):'—';
    $('#occupation').textContent=closed?'Portões fechados':(occ===null?'—':pct(occ)+(manual!=null?' (manual)':''));
    $('#occupation').classList.toggle('warn',!closed&&occ>100);
    const homeLabel=v.casa_id?name('clubes',v.casa_id):(f.querySelector('[data-key="casa_id"] input[type="text"]')?.value.trim()||'');
    const awayLabel=v.fora_id?name('clubes',v.fora_id):(f.querySelector('[data-key="fora_id"] input[type="text"]')?.value.trim()||'');
    $('#winner').textContent=v.gols_casa===''||v.gols_fora===''||!homeLabel||!awayLabel?'—':Number(v.gols_casa)===Number(v.gols_fora)?'Empate':(Number(v.gols_casa)>Number(v.gols_fora)?homeLabel:awayLabel);
  }
  if(closedGatesInput.checked)syncClosedGatesUI(false);

  const sideControllers={};
  const pendingPastedGoalSpec={casa:null,fora:null};
  let unidentifiedLineupEntries=[];
  let detectedShirtChanges=[];
  let missingEntrySeq=0;
  let linkedLineupEntries=[];
  const lineupPasteEl=form.querySelector('[data-lineup-paste]');
  const lineupProcessBtn=form.querySelector('[data-process-lineup]');
  const lineupStatusEl=form.querySelector('[data-lineup-status]');
  const lineupMissingEl=form.querySelector('[data-lineup-missing]');
  const lineupShirtChangesEl=form.querySelector('[data-lineup-shirt-changes]');
  const saveBlockHintEl=form.querySelector('[data-missing-save-hint]');
  const getSlotShirtForPlayer=(side,playerId)=>{
    if(!playerId)return null;
    const st=lineup[side];
    const s=st.starters.find(r=>r.jogador_id===playerId)||st.subs.find(r=>r.jogador_id===playerId);
    if(s&&s.numero_camisa!=null&&s.numero_camisa!=='')return s.numero_camisa;
    const pl=get('jogadores',playerId);
    return pl?.numero_camisa??null;
  };
  const renderShirtChangesPanel=()=>{
    if(!lineupShirtChangesEl)return;
    detectedShirtChanges=detectedShirtChanges.filter(ch=>{
      const pl=get('jogadores',ch.playerId);
      return Boolean(pl&&normalizeShirtVal(pl.numero_camisa)!==normalizeShirtVal(ch.newShirt));
    });
    if(!detectedShirtChanges.length){
      lineupShirtChangesEl.hidden=true;
      lineupShirtChangesEl.innerHTML='';
      return;
    }
    const n=detectedShirtChanges.length;
    lineupShirtChangesEl.hidden=false;
    lineupShirtChangesEl.innerHTML=`
      <div class="lineup-shirt-changes-head">
        <strong>${n===1?'Alteração de camisa detectada':`${n} alterações de camisa detectadas`}</strong>
        <span>Atualize o número no cadastro para este e os próximos jogos (os jogos anteriores mantêm a camisa usada em cada partida).</span>
      </div>
      <div class="lineup-missing-list">
        ${detectedShirtChanges.map(ch=>{
          const pl=get('jogadores',ch.playerId);
          const sideTxt=ch.side==='casa'?'Mandante':'Visitante';
          const oldTxt=pl?.numero_camisa!=null?`#${pl.numero_camisa}`:'sem camisa';
          return `<div class="lineup-missing-item">
            <div class="lineup-missing-row">
              <div class="lineup-missing-info">
                <span class="lineup-missing-tag">${esc(sideTxt)} · ${esc(roleLabel(ch))}</span>
                <span class="lineup-missing-name"><strong>${esc(pl?.nome_popular||ch.nome)}</strong> <small class="missing-hint">(${esc(oldTxt)} → <strong>#${esc(ch.newShirt)}</strong>)</small></span>
              </div>
              <div class="lineup-missing-actions">
                <button type="button" data-apply-shirt-change="${esc(ch.id)}">Atualizar camisa p/ #${esc(ch.newShirt)}</button>
                <button type="button" class="secondary" data-dismiss-shirt-change="${esc(ch.id)}">Manter ${esc(oldTxt)}</button>
              </div>
            </div>
          </div>`;
        }).join('')}
      </div>
    `;
    lineupShirtChangesEl.querySelectorAll('[data-apply-shirt-change]').forEach(btn=>{
      btn.onclick=async()=>{
        const ch=detectedShirtChanges.find(x=>x.id===btn.dataset.applyShirtChange);
        if(!ch)return;
        btn.disabled=true;
        btn.textContent='Atualizando…';
        const res=await updatePlayerShirtNumber(ch.playerId,ch.newShirt);
        if(!res.ok){
          btn.disabled=false;
          btn.textContent=`Atualizar camisa p/ #${ch.newShirt}`;
          notify(res.error,true);
          return;
        }
        detectedShirtChanges=detectedShirtChanges.filter(x=>x.id!==ch.id);
        renderShirtChangesPanel();
        sideControllers[ch.side]?.syncLineupValidation();
        notify(`Camisa de ${res.row.nome_popular} atualizada para #${res.newShirt} de agora em diante (jogos anteriores preservados).`);
      };
    });
    lineupShirtChangesEl.querySelectorAll('[data-dismiss-shirt-change]').forEach(btn=>{
      btn.onclick=()=>{
        detectedShirtChanges=detectedShirtChanges.filter(x=>x.id!==btn.dataset.dismissShirtChange);
        renderShirtChangesPanel();
      };
    });
  };
  const openSlotShirtDialog=(side,tipo,slotIndex)=>{
    const st=lineup[side];
    const slot=tipo==='titular'?st.starters[slotIndex]:st.subs[slotIndex];
    if(!slot?.jogador_id)return;
    const pl=get('jogadores',slot.jogador_id);
    if(!pl||pl.posicao==='Técnico')return;
    const currentSlotShirt=slot.numero_camisa??pl.numero_camisa??'';
    const currentRegShirt=pl.numero_camisa??'';
    const dialog=document.createElement('dialog');
    dialog.innerHTML=`
      <div class="dialog-header">
        <div>
          <h2>Alterar número da camisa</h2>
          <p><strong>${esc(pl.nome_popular)}</strong>${pl.clube_id?` · ${esc(name('clubes',pl.clube_id))}`:''}${currentRegShirt!==''?` · Cadastro atual: #${esc(currentRegShirt)}`:''}</p>
        </div>
        <button type="button" class="secondary dialog-close" aria-label="Fechar">×</button>
      </div>
      <form>
        <label>Novo número da camisa<input name="novo_numero" type="number" min="1" max="999" step="1" required value="${esc(currentSlotShirt)}" placeholder="Ex.: 10"></label>
        <label class="closed-gates-check" style="display:inline-flex;align-items:center;gap:8px;min-height:36px;margin-top:12px;cursor:pointer">
          <input type="checkbox" name="atualizar_cadastro" style="width:16px;height:16px;min-height:0;padding:0;margin:0;flex-shrink:0" checked>
          <span>Atualizar no cadastro do jogador (de agora em diante)</span>
        </label>
        <p style="font-size:12px;margin:6px 0 0">Os jogos anteriores continuarão com o número da camisa usado em cada partida.</p>
        <div class="dialog-message" role="status" hidden></div>
        <div class="actions">
          <button type="submit">Salvar camisa</button>
          <button type="button" class="secondary" data-close-shirt-dialog>Cancelar</button>
        </div>
      </form>
    `;
    document.body.append(dialog);
    const msgEl=dialog.querySelector('.dialog-message');
    const close=()=>dialog.close();
    dialog.querySelector('.dialog-close').onclick=close;
    dialog.querySelector('[data-close-shirt-dialog]').onclick=close;
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.addEventListener('click',e=>{if(e.target===dialog)close()});
    const dForm=dialog.querySelector('form');
    const numInput=dForm.elements.namedItem('novo_numero');
    const updateRegChk=dForm.elements.namedItem('atualizar_cadastro');
    dForm.onsubmit=async e=>{
      e.preventDefault();
      const newShirt=Number(String(numInput.value??'').trim());
      if(!Number.isInteger(newShirt)||newShirt<1||newShirt>999){
        msgEl.textContent='Informe um número de camisa válido (entre 1 e 999).';
        msgEl.classList.add('error');
        msgEl.hidden=false;
        return;
      }
      const submitBtn=dForm.querySelector('button[type="submit"]');
      if(updateRegChk.checked){
        submitBtn.disabled=true;
        submitBtn.textContent='Salvando…';
        const res=await updatePlayerShirtNumber(pl.id,newShirt);
        if(!res.ok){
          submitBtn.disabled=false;
          submitBtn.textContent='Salvar camisa';
          msgEl.textContent=res.error;
          msgEl.classList.add('error');
          msgEl.hidden=false;
          return;
        }
      }
      slot.numero_camisa=newShirt;
      detectedShirtChanges=detectedShirtChanges.filter(x=>x.playerId!==pl.id);
      renderShirtChangesPanel();
      sideControllers[side]?.syncLineupValidation();
      close();
      notify(updateRegChk.checked
        ? `Camisa de ${pl.nome_popular} atualizada para #${newShirt} no cadastro e nesta partida (jogos anteriores preservados).`
        : `Camisa de ${pl.nome_popular} definida como #${newShirt} apenas nesta partida.`);
    };
    dialog.showModal();
    numInput.focus();
    numInput.select?.();
  };
  const setLineupStatus=(text,isError=false)=>{
    lineupStatusEl.textContent=text;
    lineupStatusEl.hidden=!text;
    lineupStatusEl.classList.toggle('error',isError);
  };
  const roleLabel=entry=>entry.tipo==='titular'?`Titular ${entry.slotIndex+1}`:entry.tipo==='reserva'?`Reserva ${entry.slotIndex+1}`:'Técnico';
  const findAssignedSlotLabel=(side,playerId)=>{
    const st=lineup[side];
    const si=st.starters.findIndex(s=>s.jogador_id===playerId);
    if(si>=0)return `Titular ${si+1}`;
    const bi=st.subs.findIndex(s=>s.jogador_id===playerId);
    if(bi>=0)return `Reserva ${bi+1}`;
    if(st.coachId===playerId)return 'Técnico';
    return '';
  };
  const renderMissingLineupPanel=()=>{
    if(!unidentifiedLineupEntries.length){
      lineupMissingEl.hidden=true;
      lineupMissingEl.innerHTML='';
      saveBlockHintEl.hidden=true;
      saveBlockHintEl.textContent='';
      return;
    }
    const n=unidentifiedLineupEntries.length;
    lineupMissingEl.hidden=false;
    lineupMissingEl.innerHTML=`
      <div class="lineup-missing-head">
        <strong>${n} ${n===1?'jogador não identificado':'jogadores não identificados'} — resolução obrigatória antes de salvar</strong>
        <span>Cadastre ${n===1?'o registro abaixo':'os registros abaixo'} ou vincule um jogador já cadastrado para preencher a escalação e liberar o salvamento.</span>
      </div>
      <div class="lineup-missing-list">
        ${unidentifiedLineupEntries.map(entry=>{
          const sideTxt=entry.side==='casa'?'Mandante':'Visitante';
          const slugHint=entry.urlSlugName&&normalizePlayerKey(entry.urlSlugName)!==normalizePlayerKey(entry.nome)?` <small class="missing-slug">(${esc(entry.urlSlugName)})</small>`:'';
          const safeUrl=entry.url&&/^https?:\/\/\S+$/i.test(entry.url)?entry.url:'';
          const diag=diagnoseUnmatchedLineupEntry(entry,entry.clubId,findAssignedSlotLabel);
          const otherClubPlayer=diag.otherClubPlayer;
          const shirtChangePlayer=diag.shirtChangePlayer;
          const otherClubName=otherClubPlayer?(otherClubPlayer.clube_id?name('clubes',otherClubPlayer.clube_id):'Sem clube'):'';
          const clubName=name('clubes',entry.clubId);
          const hintParts=[...diag.messages.map(m=>`<small class="missing-hint">${esc(m)}</small>`)];
          if(otherClubPlayer){
            const otherDetails=[
              otherClubPlayer.nome_popular,
              otherClubPlayer.numero_camisa!=null?`#${otherClubPlayer.numero_camisa}`:'',
              otherClubPlayer.nome_completo&&normalizeExactPopularName(otherClubPlayer.nome_completo)!==normalizeExactPopularName(otherClubPlayer.nome_popular)?otherClubPlayer.nome_completo:''
            ].filter(Boolean).join(' · ');
            hintParts.push(`<small class="missing-hint">Encontrado em <strong>${esc(otherClubName)}</strong> (${esc(otherDetails)}).</small>`);
          }
          const hintHtml=hintParts.join(' ');
          return `<div class="lineup-missing-item" data-missing-id="${esc(entry.id)}">
            <div class="lineup-missing-row">
              <div class="lineup-missing-info">
                <span class="lineup-missing-tag">${esc(sideTxt)} · ${esc(roleLabel(entry))}</span>
                <span class="lineup-missing-name">${entry.camisa?`<span class="lineup-shirt">#${esc(entry.camisa)}</span>`:''}<strong>${esc(entry.nome||'Sem nome')}</strong>${slugHint}</span>
                ${hintHtml}
              </div>
              <div class="lineup-missing-actions">
                ${safeUrl?`<a class="paste-link" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Perfil ↗</a>`:''}
                ${shirtChangePlayer?`<button type="button" class="secondary batch-edit-last-btn" data-shirt-change-missing="${esc(entry.id)}" data-shirt-change-player="${esc(shirtChangePlayer.id)}" title="Atualizar camisa de ${esc(shirtChangePlayer.nome_popular)} para #${esc(entry.camisa)} de agora em diante (mantendo jogos anteriores)">Alterar camisa p/ #${esc(entry.camisa)}</button>`:''}
                ${otherClubPlayer?`<button type="button" class="secondary" data-transfer-missing="${esc(entry.id)}" data-transfer-player="${esc(otherClubPlayer.id)}">Mover p/ ${esc(clubName)}</button>`:''}
                <button type="button" class="secondary" data-link-missing="${esc(entry.id)}">Vincular existente</button>
                <button type="button" data-register-missing="${esc(entry.id)}">Cadastrar</button>
              </div>
            </div>
            <div class="lineup-missing-linkbox" data-linkbox="${esc(entry.id)}" hidden></div>
          </div>`;
        }).join('')}
      </div>
    `;
    const resolveMissingEntry=(entry,playerId,actionLabel='cadastrado e inserido na escalação',shirtOverride=null)=>{
      const pl=get('jogadores',playerId);
      const effectiveShirt=shirtOverride??(entry.tipo!=='tecnico'?parsePasteShirtNumber(entry.camisa):null)??pl?.numero_camisa??null;
      sideControllers[entry.side]?.assignSlot(entry.tipo,entry.slotIndex,playerId,entry.substituido,effectiveShirt);
      if(findAssignedSlotLabel(entry.side,playerId)){
        saveLineupLink(entry,playerId);
        linkedLineupEntries.push({...entry,playerId});
      }
      unidentifiedLineupEntries=unidentifiedLineupEntries.filter(e=>e.id!==entry.id);
      renderMissingLineupPanel();
      sideControllers[entry.side]?.syncSubRows();
      sideControllers[entry.side]?.applyPendingPastedGoals();
      const remaining=unidentifiedLineupEntries.length;
      if(remaining===0){
        setLineupStatus('Todos os jogadores da escalação foram identificados e preenchidos.');
        notify(`${pl?.nome_popular||'Jogador'} ${actionLabel}. Todos os jogadores estão prontos!`);
      }else{
        notify(`${pl?.nome_popular||'Jogador'} ${actionLabel}. Falta resolver ${remaining} ${remaining===1?'jogador':'jogadores'}.`);
      }
    };
    lineupMissingEl.querySelectorAll('[data-shirt-change-missing]').forEach(btn=>{
      btn.onclick=async()=>{
        const entry=unidentifiedLineupEntries.find(e=>e.id===btn.dataset.shirtChangeMissing);
        const pl=get('jogadores',btn.dataset.shirtChangePlayer);
        if(!entry||!pl)return;
        const newShirt=parsePasteShirtNumber(entry.camisa);
        if(!newShirt){notify('Número da camisa inválido na linha colada.',true);return}
        const oldShirtTxt=pl.numero_camisa!=null?`#${pl.numero_camisa}`:'sem camisa';
        const clubName=name('clubes',entry.clubId);
        const otherHolder=(data.jogadores||[]).find(p=>p.id!==pl.id&&p.clube_id===entry.clubId&&p.posicao!=='Técnico'&&normalizeShirtVal(p.numero_camisa)===String(newShirt));
        const holderNote=otherHolder?`\nObs.: atualmente "${otherHolder.nome_popular}" também está com a camisa #${newShirt} neste clube.`:'';
        if(!confirm(`Alterar número da camisa de agora em diante?\n\nJogador: ${pl.nome_popular} (${oldShirtTxt} → #${newShirt})\nClube: ${clubName}${holderNote}\n\nO cadastro do jogador será atualizado para #${newShirt} para este e os próximos jogos. Os jogos anteriores manterão a camisa ${oldShirtTxt}.`))return;
        btn.disabled=true;
        btn.textContent='Atualizando…';
        const res=await updatePlayerShirtNumber(pl.id,newShirt);
        if(!res.ok){
          btn.disabled=false;
          btn.textContent=`Alterar camisa p/ #${newShirt}`;
          notify(res.error,true);
          return;
        }
        resolveMissingEntry(entry,pl.id,`teve a camisa atualizada para #${newShirt} e foi inserido na escalação`,newShirt);
      };
    });
    lineupMissingEl.querySelectorAll('[data-transfer-missing]').forEach(btn=>{
      btn.onclick=async()=>{
        const entry=unidentifiedLineupEntries.find(e=>e.id===btn.dataset.transferMissing);
        const pl=get('jogadores',btn.dataset.transferPlayer);
        if(!entry||!pl)return;
        const targetClubName=name('clubes',entry.clubId);
        const fromClubName=pl.clube_id?name('clubes',pl.clube_id):'Sem clube';
        const dup=findDuplicatePlayerInClub({nome_completo:pl.nome_completo,data_nascimento:pl.data_nascimento,clube_id:entry.clubId},pl.id);
        if(dup){
          notify(`"${dup.nome_completo}" já está cadastrado no clube ${targetClubName}. Use "Vincular existente".`,true);
          return;
        }
        const dupKey=findDuplicateLineupKeyInClub({nome_popular:pl.nome_popular,numero_camisa:pl.numero_camisa,posicao:pl.posicao,clube_id:entry.clubId},pl.id);
        if(dupKey){
          notify(`Já existe "${dupKey.nome_popular}"${dupKey.numero_camisa!=null?` (#${dupKey.numero_camisa})`:''} cadastrado em ${targetClubName}. Use "Vincular existente".`,true);
          return;
        }
        const playerSummary=`${pl.nome_popular}${pl.numero_camisa!=null?` (#${pl.numero_camisa})`:''}${pl.nome_completo?` — ${pl.nome_completo}`:''}`;
        if(!confirm(`Confirmar transferência de clube?\n\nJogador: ${playerSummary}\nDe: ${fromClubName}\nPara: ${targetClubName}\n\nDeseja mover este jogador e inseri-lo na escalação?`))return;
        btn.disabled=true;
        btn.textContent='Movendo…';
        try{
          const {data:row,error}=await db.from('jogadores').update({clube_id:entry.clubId}).eq('id',pl.id).select('*').single();
          if(error)throw error;
          if(row?.id){
            if(row.imagem!==undefined)cacheImageLocally('jogadores',row.id,row.imagem);
            data.jogadores=data.jogadores.map(p=>p.id===row.id?row:p);
            scheduleCachePersist(['jogadores']);
          }
          resolveMissingEntry(entry,pl.id,`transferido para ${targetClubName} e inserido na escalação`);
        }catch(err){
          btn.disabled=false;
          btn.textContent=`Mover p/ ${targetClubName}`;
          notify(err.message||'Não foi possível transferir o jogador de clube.',true);
        }
      };
    });
    lineupMissingEl.querySelectorAll('[data-link-missing]').forEach(btn=>{
      btn.onclick=()=>{
        const entry=unidentifiedLineupEntries.find(e=>e.id===btn.dataset.linkMissing);
        if(!entry)return;
        const box=lineupMissingEl.querySelector(`[data-linkbox="${entry.id}"]`);
        if(!box)return;
        if(!box.hidden){box.hidden=true;box.innerHTML='';return}
        const key=`link_missing_${entry.id}`;
        const getOpts=()=>entry.tipo==='tecnico'
          ? coachOptions(entry.clubId)
          : playerOptions(entry.clubId,new Set(participatingPlayerIds(entry.side)));
        box.hidden=false;
        box.innerHTML=`<div class="lineup-link-inner">${comboBox(key,getOpts(),'',true,'Pesquise o jogador já cadastrado neste clube (nome ou camisa)')}<button type="button" class="secondary" data-close-linkbox>Fechar</button></div><div class="lineup-link-shirt-confirm" data-link-shirt-confirm hidden></div>`;
        const shirtConfirmEl=box.querySelector('[data-link-shirt-confirm]');
        const cb=bindCombo(box,key,getOpts,id=>{
          if(!id)return;
          const pl=get('jogadores',id);
          if(!pl)return;
          const isCoach=entry.tipo==='tecnico';
          const pastedShirt=isCoach?null:parsePasteShirtNumber(entry.camisa);
          const nameMatches=normalizeExactPopularName(pl.nome_popular)===normalizeExactPopularName(entry.nome);
          const shirtMatches=isCoach||(normalizeShirtVal(pl.numero_camisa)&&normalizeShirtVal(pl.numero_camisa)===normalizeShirtVal(entry.camisa));
          if(!isCoach&&pastedShirt&&!shirtMatches&&shirtConfirmEl){
            const oldTxt=pl.numero_camisa!=null?`#${pl.numero_camisa}`:'sem camisa';
            shirtConfirmEl.hidden=false;
            shirtConfirmEl.innerHTML=`
              <span><strong>${esc(pl.nome_popular)}</strong> está cadastrado como <strong>${esc(oldTxt)}</strong>, mas apareceu como <strong>#${esc(pastedShirt)}</strong> nesta escalação. Deseja atualizar a camisa no cadastro de agora em diante? (Jogos anteriores mantêm ${esc(oldTxt)}.)</span>
              <div class="lineup-missing-actions">
                <button type="button" data-confirm-update-shirt>Alterar camisa p/ #${esc(pastedShirt)} e vincular</button>
                <button type="button" class="secondary" data-confirm-keep-shirt>Vincular mantendo ${esc(oldTxt)}</button>
                <button type="button" class="secondary" data-confirm-cancel-shirt>Cancelar</button>
              </div>
            `;
            shirtConfirmEl.querySelector('[data-confirm-update-shirt]').onclick=async ev=>{
              const b=ev.currentTarget;
              b.disabled=true;
              b.textContent='Atualizando…';
              const res=await updatePlayerShirtNumber(pl.id,pastedShirt);
              if(!res.ok){
                b.disabled=false;
                b.textContent=`Alterar camisa p/ #${pastedShirt} e vincular`;
                notify(res.error,true);
                return;
              }
              resolveMissingEntry(entry,id,`teve a camisa atualizada para #${pastedShirt} e foi vinculado à escalação`,pastedShirt);
            };
            shirtConfirmEl.querySelector('[data-confirm-keep-shirt]').onclick=()=>{
              resolveMissingEntry(entry,id,'vinculado à escalação',pastedShirt);
            };
            shirtConfirmEl.querySelector('[data-confirm-cancel-shirt]').onclick=()=>{
              shirtConfirmEl.hidden=true;
              shirtConfirmEl.innerHTML='';
              cb.clear(false);
              cb.input.focus();
            };
            return;
          }
          if(!nameMatches||!shirtMatches){
            const pastedLabel=`${entry.camisa?`#${entry.camisa} `:''}${entry.nome||'Sem nome'}`;
            const selectedLabel=`${pl.numero_camisa!=null?`#${pl.numero_camisa} `:''}${pl.nome_popular}${pl.nome_completo?` (${pl.nome_completo})`:''}`;
            if(!confirm(`Confirmar vínculo manual?\n\nEscalação colada: ${pastedLabel}\nJogador selecionado: ${selectedLabel}\n\nNome popular e/ou camisa não são idênticos. Deseja realmente vincular este jogador? O vínculo ficará salvo para as próximas partidas.`)){
              cb.clear(false);
              cb.input.focus();
              return;
            }
          }
          resolveMissingEntry(entry,id,'vinculado à escalação',pastedShirt);
        },true,{
          includeAll:false,
          autoSelectOnBlur:false,
          emptyText:()=>entry.tipo==='tecnico'?'Nenhum técnico cadastrado neste clube':'Nenhum jogador disponível neste clube'
        });
        box.querySelector('[data-close-linkbox]').onclick=()=>{box.hidden=true;box.innerHTML=''};
        cb.input.focus();
      };
    });
    lineupMissingEl.querySelectorAll('[data-register-missing]').forEach(btn=>{
      btn.onclick=()=>{
        const entry=unidentifiedLineupEntries.find(e=>e.id===btn.dataset.registerMissing);
        if(!entry)return;
        openPlayerDialog(entry.clubId,row=>{
          if(row.clube_id!==entry.clubId){
            notify(`"${row.nome_popular}" foi cadastrado em outro clube e não foi inserido nesta escalação.`,true);
            return;
          }
          if((entry.tipo==='tecnico')!==(row.posicao==='Técnico')){
            notify(`"${row.nome_popular}" não corresponde à função (${entry.tipo==='tecnico'?'Técnico':'Jogador'}) e não foi inserido nesta posição.`,true);
            return;
          }
          resolveMissingEntry(entry,row.id,'cadastrado e inserido na escalação');
        },{
          nome_popular:entry.nome,
          posicao:entry.tipo==='tecnico'?'Técnico':'',
          numero_camisa:entry.camisa||'',
          url:entry.url||'',
          expectedLineupEntry:entry
        });
      };
    });
    saveBlockHintEl.hidden=false;
    saveBlockHintEl.textContent=`Resolva ${n===1?'1 jogador não identificado':`${n} jogadores não identificados`} para liberar o salvamento.`;
  };
  const tryResolveMissingWithNewPlayer=(side,row)=>{
    const candidates=unidentifiedLineupEntries.filter(e=>e.side===side&&e.clubId===row.clube_id);
    if(!candidates.length)return false;
    for(const entry of candidates){
      if(entry.tipo==='tecnico'&&row.posicao!=='Técnico')continue;
      if(entry.tipo!=='tecnico'&&row.posicao==='Técnico')continue;
      const used=new Set(participatingPlayerIds(side));
      const matched=matchLineupPerson(entry,row.clube_id,used);
      if(matched&&matched.id===row.id){
        sideControllers[side]?.assignSlot(entry.tipo,entry.slotIndex,row.id,entry.substituido);
        saveLineupLink(entry,row.id);
        unidentifiedLineupEntries=unidentifiedLineupEntries.filter(e=>e.id!==entry.id);
        renderMissingLineupPanel();
        sideControllers[side]?.syncSubRows();
        sideControllers[side]?.applyPendingPastedGoals();
        return true;
      }
    }
    return false;
  };
  function participatingPlayerIds(side){
    const st=lineup[side];
    return [...st.starters.map(s=>s.jogador_id),...st.subs.map(s=>s.jogador_id)].filter(Boolean);
  }
  function participatingPlayerOptions(side,excludePlayerId=''){
    const ids=new Set(participatingPlayerIds(side));
    return [...ids]
      .filter(id=>id&&id!==excludePlayerId)
      .map(id=>get('jogadores',id))
      .filter(Boolean)
      .sort((a,b)=>a.nome_popular.localeCompare(b.nome_popular,'pt-BR'))
      .map(p=>playerOptionItem(p,{showShirt:true}));
  }
  function lineupExcludeSet(side,skipType,skipIndex){
    const st=lineup[side], set=new Set();
    st.starters.forEach((s,i)=>{if(!(skipType==='starter'&&i===skipIndex)&&s.jogador_id)set.add(s.jogador_id)});
    st.subs.forEach((s,i)=>{if(!(skipType==='sub'&&i===skipIndex)&&s.jogador_id)set.add(s.jogador_id)});
    return set;
  }

  function setupTeamPanel(side){
    const panelEl=form.querySelector(`.team-panel[data-side="${side}"]`);
    const isHome=side==='casa';
    const sideLabel=isHome?'Mandante':'Visitante';
    const ownGoalLabel=isHome?'Gols contra a favor do mandante':'Gols contra a favor do visitante';
    panelEl.innerHTML=`
      <div class="team-header">
        <div class="team-title" data-team-title></div>
        <button type="button" class="secondary" data-new-player>Cadastrar jogador</button>
      </div>
      <div class="team-ignored-box" data-team-ignored hidden></div>
      <div class="team-lineup-body" data-team-body>
      <label>Formação tática<input type="text" name="formacao_${side}" list="formations-list" autocomplete="off" placeholder="Ex.: 4-3-3, 4-2-3-1, 3-4-3" value="${esc(lineup[side].formation)}"></label>
      <div class="lineup-section">
        <div class="lineup-section-head">
          <h4>Titulares (11 obrigatórios)</h4>
          <span class="lineup-badge" data-starters-badge>0/11</span>
        </div>
        <div class="lineup-list" data-starters-list></div>
      </div>
      <div class="lineup-section">
        <div class="lineup-section-head">
          <h4>Reservas que entraram (até ${MAX_SUBS})</h4>
          <span class="lineup-badge" data-subs-badge>0 substituídos · 0 reservas</span>
        </div>
        <div class="lineup-list" data-subs-list></div>
      </div>
      <div class="lineup-section">
        <div class="lineup-section-head">
          <h4>Técnico</h4>
          <span class="lineup-badge" data-coach-badge>Opcional</span>
        </div>
        <div class="lineup-list" data-coach-slot></div>
      </div>
      <div class="lineup-section">
        <div class="lineup-section-head">
          <h4>Gols e assistências</h4>
          <span class="lineup-badge" data-goals-badge>0 gols</span>
        </div>
        <div class="lineup-list" data-goals-list></div>
        <div class="own-goal-field">
          <label>${ownGoalLabel}<input type="number" name="gols_contra_${side}" min="0" step="1" value="${esc(lineup[side].ownGoals)}"></label>
        </div>
      </div>
      </div>
    `;

    const titleEl=panelEl.querySelector('[data-team-title]');
    const newPlayerBtn=panelEl.querySelector('[data-new-player]');
    const ignoredBoxEl=panelEl.querySelector('[data-team-ignored]');
    const lineupBodyEl=panelEl.querySelector('[data-team-body]');
    const startersListEl=panelEl.querySelector('[data-starters-list]');
    const subsListEl=panelEl.querySelector('[data-subs-list]');
    const coachSlotEl=panelEl.querySelector('[data-coach-slot]');
    const goalsListEl=panelEl.querySelector('[data-goals-list]');
    const startersBadge=panelEl.querySelector('[data-starters-badge]');
    const subsBadge=panelEl.querySelector('[data-subs-badge]');
    const coachBadge=panelEl.querySelector('[data-coach-badge]');
    const goalsBadge=panelEl.querySelector('[data-goals-badge]');
    const formationInput=panelEl.querySelector(`input[name="formacao_${side}"]`);
    const ownGoalInput=panelEl.querySelector(`input[name="gols_contra_${side}"]`);
    const starterCombos=[];
    const starterRows=[];
    const starterChecks=[];
    const subCombos=[];
    const subRows=[];
    const subChecks=[];
    let coachCombo=null;
    let coachRowEl=null;
    let goalCombos=[];
    let assistCombos=[];
    let goalRowsEls=[];

    formationInput.addEventListener('input',()=>{lineup[side].formation=formationInput.value});

    const updateHeader=()=>{
      const club=get('clubes',lineup[side].clubId);
      titleEl.innerHTML=`${club?img(club):''}<div><small>${sideLabel}</small><h3>${club?esc(club.nome):`Selecione o ${sideLabel.toLowerCase()}`}</h3></div>`;
    };

    const updateBadges=()=>{
      const st=lineup[side];
      const filledStarters=st.starters.filter(s=>s.jogador_id).length;
      startersBadge.textContent=`${filledStarters}/11`;
      startersBadge.className='lineup-badge '+(filledStarters===11?'ok':'');

      const checkedSubs=st.starters.filter(s=>s.substituido).length+st.subs.filter(s=>s.jogador_id&&s.substituido).length;
      const filledSubs=st.subs.filter(s=>s.jogador_id).length;
      if(checkedSubs>MAX_SUBS){
        subsBadge.textContent=`Máx. ${MAX_SUBS} substituições (${checkedSubs} marcados)`;
        subsBadge.className='lineup-badge warn';
      }else{
        subsBadge.textContent=`${checkedSubs} substituído${checkedSubs===1?'':'s'} · ${filledSubs} reserva${filledSubs===1?'':'s'}`;
        subsBadge.className='lineup-badge '+(checkedSubs===filledSubs?(checkedSubs>0?'ok':''):'warn');
      }

      coachBadge.textContent=st.coachId?'Definido':'Opcional';
      coachBadge.className='lineup-badge '+(st.coachId?'ok':'');

      const score=sideScore(side);
      const own=Math.max(0,Number.isInteger(st.ownGoals)?st.ownGoals:0);
      const target=Math.max(0,score-own);
      const assigned=st.goals.filter(g=>g.autor_id).length;
      const assignedAssists=st.goals.filter(g=>g.assistente_id).length;
      if(own>score){
        goalsBadge.textContent='Gols contra excedem o placar';
        goalsBadge.className='lineup-badge warn';
      }else if(target===0){
        goalsBadge.textContent=own>0?`${own} gol${own===1?'':'s'} contra`:'Sem gols';
        goalsBadge.className='lineup-badge ok';
      }else{
        const assistTxt=assignedAssists?` · ${assignedAssists} assist.`:'';
        goalsBadge.textContent=`${assigned}/${target} gol${target===1?'':'s'}${assistTxt}`;
        goalsBadge.className='lineup-badge '+(assigned===target?'ok':'warn');
      }
    };

    const renderGoalsList=()=>{
      const st=lineup[side];
      const score=sideScore(side);
      const own=Math.max(0,Number.isInteger(st.ownGoals)?st.ownGoals:0);
      reconcileSideGoals(st,score);
      const participating=new Set(participatingPlayerIds(side));
      st.goals.forEach(g=>{
        if(g.autor_id&&!participating.has(g.autor_id))g.autor_id='';
        if(g.assistente_id&&(!participating.has(g.assistente_id)||g.assistente_id===g.autor_id))g.assistente_id='';
      });
      goalsListEl.innerHTML='';
      goalCombos=[];
      assistCombos=[];
      goalRowsEls=[];
      if(!st.goals.length){
        const empty=document.createElement('div');
        empty.className='goal-empty';
        empty.textContent=own>score?'Gols contra maior que o placar do time.':score===0?'Informe os gols no placar para registrar os autores e assistências.':'Todos os gols foram marcados como gol contra.';
        goalsListEl.append(empty);
        updateBadges();
        return;
      }
      const headerRow=document.createElement('div');
      headerRow.className='goal-pair-header';
      headerRow.innerHTML='<span></span><span>Autor do gol</span><span>Assistente (opcional)</span>';
      goalsListEl.append(headerRow);
      st.goals.forEach((g,idx)=>{
        const row=document.createElement('div');
        row.className='goal-pair-row';
        const scorerKey=`${side}_gol_${idx}`;
        const assisterKey=`${side}_assist_${idx}`;
        const scorerItems=participatingPlayerOptions(side);
        const assisterItems=participatingPlayerOptions(side,g.autor_id);
        const gp=g.autor_id?get('jogadores',g.autor_id):null;
        const ap=g.assistente_id?get('jogadores',g.assistente_id):null;
        row.innerHTML=`
          <span class="lineup-num">${idx+1}.</span>
          <div class="goal-pair-slot" data-goal-scorer>
            <span class="lineup-meta-avatar" data-player-avatar>${playerAvatarMarkup(gp)}</span>
            <span class="lineup-meta-shirt" data-player-shirt>${playerShirtMarkup(gp,getSlotShirtForPlayer(side,g.autor_id))}</span>
            ${comboBox(scorerKey,scorerItems,g.autor_id,true,'Autor do gol')}
          </div>
          <div class="goal-pair-slot" data-goal-assister>
            <span class="lineup-meta-avatar" data-player-avatar>${playerAvatarMarkup(ap)}</span>
            <span class="lineup-meta-shirt" data-player-shirt>${playerShirtMarkup(ap,getSlotShirtForPlayer(side,g.assistente_id))}</span>
            ${comboBox(assisterKey,assisterItems,g.assistente_id,true,'Assistente (opcional)')}
          </div>
        `;
        goalsListEl.append(row);
        goalRowsEls.push(row);
        const scorerSlot=row.querySelector('[data-goal-scorer]');
        const assisterSlot=row.querySelector('[data-goal-assister]');
        let assisterComboRef=null;
        const moveAfterAssister=()=>{
          const nextInput=goalCombos[idx+1]?.input;
          if(nextInput){
            nextInput.focus();
            return true;
          }
          if(side==='casa'&&areSideGoalsComplete('casa')&&sideControllers.fora?.focusFirstPendingGoal())return true;
          return false;
        };
        const sc=bindCombo(scorerSlot,scorerKey,()=>participatingPlayerOptions(side),id=>{
          st.goals[idx].autor_id=id;
          updateRowPlayerMeta(scorerSlot,id,getSlotShirtForPlayer(side,id));
          if(id&&st.goals[idx].assistente_id===id){
            st.goals[idx].assistente_id='';
            assisterComboRef?.clear(false);
            updateRowPlayerMeta(assisterSlot,'');
          }else{
            assisterComboRef?.validateSelection();
          }
          updateBadges();
        },true,{
          includeAll:false,
          autoSelectOnBlur:true,
          advance:()=>{
            if(assisterComboRef?.input){
              assisterComboRef.input.focus();
              return true;
            }
            return moveAfterAssister();
          },
          emptyText:()=>participatingPlayerIds(side).length?'Nenhum jogador disponível':'Escale os jogadores primeiro',
          onClear:()=>{st.goals[idx].autor_id='';updateRowPlayerMeta(scorerSlot,'');updateBadges()}
        });
        const ac=bindCombo(assisterSlot,assisterKey,()=>participatingPlayerOptions(side,st.goals[idx].autor_id),id=>{
          st.goals[idx].assistente_id=id;
          updateRowPlayerMeta(assisterSlot,id,getSlotShirtForPlayer(side,id));
          updateBadges();
        },true,{
          includeAll:false,
          autoSelectOnBlur:true,
          advance:()=>moveAfterAssister(),
          emptyText:()=>participatingPlayerIds(side).length?'Nenhum outro jogador escalado':'Escale os jogadores primeiro',
          onClear:()=>{st.goals[idx].assistente_id='';updateRowPlayerMeta(assisterSlot,'');updateBadges()}
        });
        assisterComboRef=ac;
        // Se o assistente ficar em branco, Tab ou Enter avança para o próximo gol (ou para o visitante)
        ac.input.addEventListener('keydown',e=>{
          if((e.key==='Tab'&&!e.shiftKey)||e.key==='Enter'){
            if(!ac.hidden.value&&!ac.input.value.trim()){
              if(moveAfterAssister())e.preventDefault();
            }
          }
        });
        goalCombos.push(sc);
        assistCombos.push(ac);
      });
      updateBadges();
    };

    const removeSubsEmptyHint=()=>{
      const emptyEl=subsListEl.querySelector('[data-subs-empty]');
      if(emptyEl)emptyEl.remove();
    };
    const renderSubsEmptyHint=()=>{
      if(subRows.length||subsListEl.querySelector('[data-subs-empty]'))return;
      const empty=document.createElement('div');
      empty.className='goal-empty';
      empty.dataset.subsEmpty='';
      empty.textContent=`Marque "Substituído" nos jogadores para adicionar os reservas que entraram (até ${MAX_SUBS}).`;
      subsListEl.append(empty);
    };
    const desiredSubRowCount=(minRows=0,{ignorePending=false}={})=>{
      const st=lineup[side];
      const checkedSubs=st.starters.filter(s=>s.substituido).length+st.subs.filter(s=>s.jogador_id&&s.substituido).length;
      let highestActive=0;
      for(let i=st.subs.length-1;i>=0;i--){
        if(st.subs[i].jogador_id||subCombos[i]?.input.value.trim()){highestActive=i+1;break}
      }
      let highestMissing=0;
      if(!ignorePending){
        for(const e of unidentifiedLineupEntries){
          if(e.side===side&&e.tipo==='reserva'&&Number.isInteger(e.slotIndex)){
            highestMissing=Math.max(highestMissing,e.slotIndex+1);
          }
        }
      }
      return Math.min(MAX_SUBS,Math.max(checkedSubs,highestActive,highestMissing,minRows));
    };
    const compactExcessEmptySubs=()=>{
      if(unidentifiedLineupEntries.some(e=>e.side===side&&e.tipo==='reserva'))return;
      const st=lineup[side];
      const checkedSubs=st.starters.filter(s=>s.substituido).length+st.subs.filter(s=>s.jogador_id&&s.substituido).length;
      let highestActive=0;
      for(let i=st.subs.length-1;i>=0;i--){
        if(st.subs[i].jogador_id||subCombos[i]?.input.value.trim()){highestActive=i+1;break}
      }
      if(highestActive<=checkedSubs)return;
      const kept=[];
      const indexMap=new Map();
      let removed=0;
      const maxRemovable=highestActive-checkedSubs;
      for(let i=0;i<highestActive;i++){
        const hasPlayer=Boolean(st.subs[i].jogador_id);
        const hasTypedText=Boolean(subCombos[i]?.input.value.trim());
        if(!hasPlayer&&!hasTypedText&&removed<maxRemovable){
          removed++;
          continue;
        }
        indexMap.set(i,kept.length);
        kept.push({
          jogador_id:st.subs[i].jogador_id,
          substituido:Boolean(st.subs[i].substituido),
          numero_camisa:st.subs[i].numero_camisa??null,
          typedText:hasPlayer?'':(subCombos[i]?.input.value||'')
        });
      }
      if(!removed)return;
      linkedLineupEntries=linkedLineupEntries.filter(e=>{
        if(e.side!==side||e.tipo!=='reserva')return true;
        if(!indexMap.has(e.slotIndex))return false;
        e.slotIndex=indexMap.get(e.slotIndex);
        return true;
      });
      for(let i=0;i<MAX_SUBS;i++){
        st.subs[i]=i<kept.length
          ? {jogador_id:kept[i].jogador_id,substituido:kept[i].substituido,numero_camisa:kept[i].numero_camisa}
          : {jogador_id:'',substituido:false,numero_camisa:null};
      }
      const clubId=st.clubId;
      for(let i=0;i<subRows.length;i++){
        const entry=st.subs[i];
        if(entry.jogador_id){
          const opt=playerOptions(clubId,lineupExcludeSet(side,'sub',i)).find(o=>o.id===entry.jogador_id);
          if(opt)subCombos[i].choose(opt,false);
          else subCombos[i].clear(false);
          subChecks[i].disabled=false;
          subChecks[i].checked=Boolean(entry.substituido);
        }else{
          const typed=i<kept.length?kept[i].typedText:'';
          subCombos[i].clear(false);
          if(typed)subCombos[i].input.value=typed;
          subChecks[i].disabled=true;
          subChecks[i].checked=false;
        }
        updateRowPlayerMeta(subRows[i],entry.jogador_id,entry.numero_camisa,{clickableShirt:true});
      }
    };
    const appendSubRow=i=>{
      removeSubsEmptyHint();
      const row=document.createElement('div');
      row.className='lineup-row sub-row';
      const key=`${side}_reserva_${i+1}`;
      const items=playerOptions(lineup[side].clubId,lineupExcludeSet(side,'sub',i));
      const sp=lineup[side].subs[i].jogador_id?get('jogadores',lineup[side].subs[i].jogador_id):null;
      const subChecked=Boolean(sp&&lineup[side].subs[i].substituido);
      lineup[side].subs[i].substituido=subChecked;
      row.innerHTML=`<span class="lineup-num">${i+1}.</span><span class="lineup-meta-avatar" data-player-avatar>${playerAvatarMarkup(sp)}</span><span class="lineup-meta-shirt" data-player-shirt>${playerShirtMarkup(sp,lineup[side].subs[i].numero_camisa,{clickable:true})}</span>${comboBox(key,items,lineup[side].subs[i].jogador_id,true,`Reserva ${i+1}`)}<label class="sub-check"><input type="checkbox" ${subChecked?'checked':''} ${sp?'':'disabled'}>Substituído</label>`;
      subsListEl.append(row);
      subRows.push(row);
      row.querySelector('[data-player-shirt]').addEventListener('click',e=>{
        if(e.target.closest('[data-edit-slot-shirt]'))openSlotShirtDialog(side,'reserva',i);
      });
      const chk=row.querySelector('input[type="checkbox"]');
      const cb=bindCombo(row,key,()=>playerOptions(lineup[side].clubId,lineupExcludeSet(side,'sub',i)),id=>{
        lineup[side].subs[i].jogador_id=id;
        lineup[side].subs[i].numero_camisa=id?(get('jogadores',id)?.numero_camisa??null):null;
        chk.disabled=!id;
        if(!id){lineup[side].subs[i].substituido=false;chk.checked=false}
        updateRowPlayerMeta(row,id,lineup[side].subs[i].numero_camisa,{clickableShirt:true});
        syncLineupValidation();
      },true,{
        includeAll:false,
        autoSelectOnBlur:true,
        advance:()=>(subCombos[i+1]?.input||coachCombo?.input||goalCombos[0]?.input||ownGoalInput)?.focus(),
        emptyText:()=>!lineup[side].clubId?`Selecione o ${sideLabel.toLowerCase()} primeiro`:data.jogadores.some(p=>p.clube_id===lineup[side].clubId&&p.posicao!=='Técnico')?'Nenhum jogador disponível':'Nenhum jogador cadastrado neste clube',
        onClear:()=>{lineup[side].subs[i].jogador_id='';lineup[side].subs[i].numero_camisa=null;lineup[side].subs[i].substituido=false;chk.checked=false;chk.disabled=true;updateRowPlayerMeta(row,'',null,{clickableShirt:true});syncLineupValidation()}
      });
      chk.addEventListener('change',()=>{
        lineup[side].subs[i].substituido=chk.checked;
        compactExcessEmptySubs();
        syncSubRows();
        updateBadges();
      });
      subCombos.push(cb);
      subChecks.push(chk);
    };
    const syncSubRows=(minRows=0,{ignorePending=false}={})=>{
      const target=desiredSubRowCount(minRows,{ignorePending});
      while(subRows.length<target){
        appendSubRow(subRows.length);
      }
      while(subRows.length>target){
        const idx=subRows.length-1;
        lineup[side].subs[idx].jogador_id='';
        lineup[side].subs[idx].numero_camisa=null;
        lineup[side].subs[idx].substituido=false;
        subRows.pop().remove();
        subCombos.pop();
        subChecks.pop();
      }
      if(subRows.length===0)renderSubsEmptyHint();
      else removeSubsEmptyHint();
    };

    const syncLineupValidation=(minSubRows=0,{ignorePending=false}={})=>{
      starterCombos.forEach((c,i)=>{c.validateSelection();if(!c.hidden.value){lineup[side].starters[i].jogador_id='';lineup[side].starters[i].numero_camisa=null}updateRowPlayerMeta(starterRows[i],lineup[side].starters[i].jogador_id,lineup[side].starters[i].numero_camisa,{clickableShirt:true})});
      subCombos.forEach((c,i)=>{
        c.validateSelection();
        if(!c.hidden.value){
          lineup[side].subs[i].jogador_id='';
          lineup[side].subs[i].numero_camisa=null;
          lineup[side].subs[i].substituido=false;
          if(subChecks[i]){subChecks[i].checked=false;subChecks[i].disabled=true}
        }else if(subChecks[i]){
          subChecks[i].disabled=false;
        }
        updateRowPlayerMeta(subRows[i],lineup[side].subs[i].jogador_id,lineup[side].subs[i].numero_camisa,{clickableShirt:true});
      });
      if(!ignorePending&&minSubRows===0)compactExcessEmptySubs();
      syncSubRows(minSubRows,{ignorePending});
      if(coachCombo){
        coachCombo.validateSelection();
        if(!coachCombo.hidden.value)lineup[side].coachId='';
        updateRowPlayerMeta(coachRowEl,lineup[side].coachId);
      }
      const participating=new Set(participatingPlayerIds(side));
      let goalChanged=false;
      lineup[side].goals.forEach(g=>{
        if(g.autor_id&&!participating.has(g.autor_id)){g.autor_id='';goalChanged=true}
        if(g.assistente_id&&(!participating.has(g.assistente_id)||g.assistente_id===g.autor_id)){g.assistente_id='';goalChanged=true}
      });
      if(goalChanged){
        renderGoalsList();
      }else{
        goalCombos.forEach((sc,i)=>{sc.validateSelection();const aid=lineup[side].goals[i]?.autor_id;updateRowPlayerMeta(goalRowsEls[i]?.querySelector('[data-goal-scorer]'),aid,getSlotShirtForPlayer(side,aid))});
        assistCombos.forEach((ac,i)=>{ac.validateSelection();const asid=lineup[side].goals[i]?.assistente_id;updateRowPlayerMeta(goalRowsEls[i]?.querySelector('[data-goal-assister]'),asid,getSlotShirtForPlayer(side,asid))});
      }
      updateBadges();
    };

    // Build 11 starter rows
    for(let i=0;i<11;i++){
      const row=document.createElement('div');
      row.className='lineup-row';
      const key=`${side}_titular_${i+1}`;
      const items=playerOptions(lineup[side].clubId,lineupExcludeSet(side,'starter',i));
      const sp=lineup[side].starters[i].jogador_id?get('jogadores',lineup[side].starters[i].jogador_id):null;
      row.innerHTML=`<span class="lineup-num">${i+1}.</span><span class="lineup-meta-avatar" data-player-avatar>${playerAvatarMarkup(sp)}</span><span class="lineup-meta-shirt" data-player-shirt>${playerShirtMarkup(sp,lineup[side].starters[i].numero_camisa,{clickable:true})}</span>${comboBox(key,items,lineup[side].starters[i].jogador_id,false,`Titular ${i+1}`)}<label class="sub-check"><input type="checkbox" ${lineup[side].starters[i].substituido?'checked':''}>Substituído</label>`;
      startersListEl.append(row);
      starterRows.push(row);
      row.querySelector('[data-player-shirt]').addEventListener('click',e=>{
        if(e.target.closest('[data-edit-slot-shirt]'))openSlotShirtDialog(side,'titular',i);
      });
      const cb=bindCombo(row,key,()=>playerOptions(lineup[side].clubId,lineupExcludeSet(side,'starter',i)),id=>{
        lineup[side].starters[i].jogador_id=id;
        lineup[side].starters[i].numero_camisa=id?(get('jogadores',id)?.numero_camisa??null):null;
        updateRowPlayerMeta(row,id,lineup[side].starters[i].numero_camisa,{clickableShirt:true});
        syncLineupValidation();
      },false,{
        advance:()=>(starterCombos[i+1]?.input||subCombos[0]?.input||coachCombo?.input||goalCombos[0]?.input||ownGoalInput)?.focus(),
        emptyText:()=>!lineup[side].clubId?`Selecione o ${sideLabel.toLowerCase()} primeiro`:data.jogadores.some(p=>p.clube_id===lineup[side].clubId&&p.posicao!=='Técnico')?'Nenhum jogador disponível':'Nenhum jogador cadastrado neste clube',
        onClear:()=>{lineup[side].starters[i].jogador_id='';lineup[side].starters[i].numero_camisa=null;updateRowPlayerMeta(row,'',null,{clickableShirt:true});syncLineupValidation()}
      });
      const chk=row.querySelector('input[type="checkbox"]');
      chk.addEventListener('change',()=>{
        lineup[side].starters[i].substituido=chk.checked;
        compactExcessEmptySubs();
        syncSubRows();
        updateBadges();
      });
      starterCombos.push(cb);
      starterChecks.push(chk);
    }

    // Build proportional substitute rows (up to MAX_SUBS)
    syncSubRows();

    // Build coach row below last substitute
    coachRowEl=document.createElement('div');
    coachRowEl.className='lineup-row coach-row';
    const coachKey=`${side}_tecnico`;
    const initialCoach=lineup[side].coachId?get('jogadores',lineup[side].coachId):null;
    coachRowEl.innerHTML=`<span class="lineup-meta-avatar" data-player-avatar>${playerAvatarMarkup(initialCoach)}</span>${comboBox(coachKey,coachOptions(lineup[side].clubId),lineup[side].coachId,true,'Técnico (opcional)')}`;
    coachSlotEl.append(coachRowEl);
    coachCombo=bindCombo(coachRowEl,coachKey,()=>coachOptions(lineup[side].clubId),id=>{
      lineup[side].coachId=id;
      updateRowPlayerMeta(coachRowEl,id);
      updateBadges();
    },true,{
      includeAll:false,
      autoSelectOnBlur:true,
      advance:()=>(goalCombos[0]?.input||ownGoalInput)?.focus(),
      emptyText:()=>!lineup[side].clubId?`Selecione o ${sideLabel.toLowerCase()} primeiro`:'Nenhum técnico cadastrado neste clube',
      onClear:()=>{lineup[side].coachId='';updateRowPlayerMeta(coachRowEl,'');updateBadges()}
    });

    ownGoalInput.addEventListener('input',()=>{
      const wasComplete=areSideGoalsComplete(side);
      if(ownGoalInput.value===''){lineup[side].ownGoals=0;renderGoalsList();return}
      const n=Number(ownGoalInput.value);
      lineup[side].ownGoals=Number.isInteger(n)&&n>=0?n:0;
      renderGoalsList();
      if(side==='casa'&&!wasComplete&&areSideGoalsComplete('casa'))sideControllers.fora?.focusFirstPendingGoal();
    });
    ownGoalInput.addEventListener('change',()=>{
      const wasComplete=areSideGoalsComplete(side);
      const n=Number(ownGoalInput.value);
      lineup[side].ownGoals=Number.isInteger(n)&&n>=0?n:0;
      ownGoalInput.value=String(lineup[side].ownGoals);
      renderGoalsList();
      if(side==='casa'&&!wasComplete&&areSideGoalsComplete('casa'))sideControllers.fora?.focusFirstPendingGoal();
    });

    panelEl.querySelector('[data-new-player]').onclick=()=>openPlayerDialog(lineup[side].clubId,row=>{
      const resolvedMissing=tryResolveMissingWithNewPlayer(side,row);
      if(!resolvedMissing&&row.posicao==='Técnico'&&row.clube_id===lineup[side].clubId&&!lineup[side].coachId){
        const opt=coachOptions(lineup[side].clubId).find(c=>c.id===row.id);
        if(opt){
          lineup[side].coachId=row.id;
          coachCombo.choose(opt,false);
          updateRowPlayerMeta(coachRowEl,row.id);
        }
      }
      notify(`${row.posicao==='Técnico'?'Técnico':'Jogador'} ${row.nome_popular} cadastrado${resolvedMissing?' e inserido na escalação':' e disponível para escalação'}.`);
      syncLineupValidation();
    });

    const assignSlot=(tipo,slotIndex,playerId,substituido=false,shirtOverride=null)=>{
      const clubId=lineup[side].clubId;
      const resolvedShirt=playerId?(shirtOverride??get('jogadores',playerId)?.numero_camisa??null):null;
      if(tipo==='titular'&&slotIndex>=0&&slotIndex<11){
        lineup[side].starters[slotIndex].jogador_id=playerId||'';
        lineup[side].starters[slotIndex].numero_camisa=resolvedShirt;
        lineup[side].starters[slotIndex].substituido=Boolean(substituido);
        starterChecks[slotIndex].checked=Boolean(substituido);
        if(playerId){
          const opt=playerOptions(clubId,lineupExcludeSet(side,'starter',slotIndex)).find(o=>o.id===playerId);
          if(opt)starterCombos[slotIndex].choose(opt,false);
          else{lineup[side].starters[slotIndex].jogador_id='';lineup[side].starters[slotIndex].numero_camisa=null;starterCombos[slotIndex].clear(false)}
        }else{
          starterCombos[slotIndex].clear(false);
        }
        updateRowPlayerMeta(starterRows[slotIndex],lineup[side].starters[slotIndex].jogador_id,lineup[side].starters[slotIndex].numero_camisa,{clickableShirt:true});
      }else if(tipo==='reserva'&&slotIndex>=0&&slotIndex<MAX_SUBS){
        if(playerId)syncSubRows(slotIndex+1);
        lineup[side].subs[slotIndex].jogador_id=playerId||'';
        lineup[side].subs[slotIndex].numero_camisa=resolvedShirt;
        if(playerId){
          const opt=playerOptions(clubId,lineupExcludeSet(side,'sub',slotIndex)).find(o=>o.id===playerId);
          if(opt){
            subCombos[slotIndex].choose(opt,false);
            lineup[side].subs[slotIndex].substituido=Boolean(substituido);
            subChecks[slotIndex].disabled=false;
            subChecks[slotIndex].checked=Boolean(substituido);
          }else{
            lineup[side].subs[slotIndex].jogador_id='';
            lineup[side].subs[slotIndex].numero_camisa=null;
            lineup[side].subs[slotIndex].substituido=false;
            subChecks[slotIndex].checked=false;
            subChecks[slotIndex].disabled=true;
            subCombos[slotIndex].clear(false);
          }
        }else if(subCombos[slotIndex]){
          lineup[side].subs[slotIndex].numero_camisa=null;
          lineup[side].subs[slotIndex].substituido=false;
          subChecks[slotIndex].checked=false;
          subChecks[slotIndex].disabled=true;
          subCombos[slotIndex].clear(false);
        }else{
          lineup[side].subs[slotIndex].numero_camisa=null;
          lineup[side].subs[slotIndex].substituido=false;
        }
        if(subRows[slotIndex])updateRowPlayerMeta(subRows[slotIndex],lineup[side].subs[slotIndex].jogador_id,lineup[side].subs[slotIndex].numero_camisa,{clickableShirt:true});
      }else if(tipo==='tecnico'){
        lineup[side].coachId=playerId||'';
        if(playerId){
          const opt=coachOptions(clubId).find(o=>o.id===playerId);
          if(opt)coachCombo.choose(opt,false);
          else{lineup[side].coachId='';coachCombo.clear(false)}
        }else{
          coachCombo.clear(false);
        }
        updateRowPlayerMeta(coachRowEl,lineup[side].coachId);
      }
      syncLineupValidation();
    };

      const resolvePastedEventPlayerId=(ref,excludeId='')=>{
        if(!ref)return '';
        const participating=new Set(participatingPlayerIds(side));
        if(ref.slotRef){
          const slotArr=ref.slotRef.tipo==='titular'?lineup[side].starters:lineup[side].subs;
          const sid=slotArr[ref.slotRef.slotIndex]?.jogador_id||'';
          if(sid&&sid!==excludeId&&participating.has(sid))return sid;
        }
        const clubId=lineup[side].clubId;
        if(clubId&&ref.url){
          const linked=findLinkedPlayer({tipo:'titular',nome:ref.nome,url:ref.url,urlSlugName:ref.urlSlugName},clubId);
          if(linked&&linked.id!==excludeId&&participating.has(linked.id))return linked.id;
        }
        const partPlayers=[...participating].filter(id=>id&&id!==excludeId).map(id=>get('jogadores',id)).filter(Boolean);
        const targetKey=normalizePlayerKey(ref.nome);
        const slugKey=normalizePlayerKey(ref.urlSlugName);
        if(targetKey){
          const exactPop=partPlayers.filter(p=>normalizePlayerKey(p.nome_popular)===targetKey);
          if(exactPop.length===1)return exactPop[0].id;
          const exactFull=partPlayers.filter(p=>normalizePlayerKey(p.nome_completo)===targetKey);
          if(exactFull.length===1)return exactFull[0].id;
          const byTok=partPlayers.filter(p=>{
            const pk=normalizePlayerKey(p.nome_popular), fk=normalizePlayerKey(p.nome_completo);
            return (pk&&(hasTokenSequence(targetKey,pk)||hasTokenSequence(pk,targetKey)))||(fk&&(hasTokenSequence(targetKey,fk)||hasTokenSequence(fk,targetKey)));
          });
          if(byTok.length===1)return byTok[0].id;
        }
        if(slugKey){
          const bySlug=partPlayers.filter(p=>{
            const pk=normalizePlayerKey(p.nome_popular), fk=normalizePlayerKey(p.nome_completo);
            return pk===slugKey||fk===slugKey||(fk&&hasTokenSequence(fk,slugKey));
          });
          if(bySlug.length===1)return bySlug[0].id;
        }
        return '';
      };

      const applyPendingPastedGoals=(overwrite=false)=>{
        const spec=pendingPastedGoalSpec[side];
        if(!spec)return;
        const st=lineup[side];
        const score=sideScore(side);
        if(overwrite){
          st.ownGoals=spec.ownGoals||0;
          ownGoalInput.value=String(st.ownGoals);
          st.goals=[];
        }
        reconcileSideGoals(st,score);
        let changed=overwrite;
        spec.goals.forEach((gSpec,idx)=>{
          if(!st.goals[idx])return;
          const cur=st.goals[idx];
          if(overwrite||!cur.autor_id){
            const aid=resolvePastedEventPlayerId(gSpec.autor);
            if(aid&&cur.autor_id!==aid){cur.autor_id=aid;changed=true}
          }
          if(gSpec.assistente&&(overwrite||!cur.assistente_id)){
            const asid=resolvePastedEventPlayerId(gSpec.assistente,cur.autor_id);
            if(asid&&cur.assistente_id!==asid){cur.assistente_id=asid;changed=true}
          }
        });
        if(changed)renderGoalsList();
      };

    const applyParsedSide=(bucket,{hasScore=false}={})=>{
      const clubId=lineup[side].clubId;
      if(bucket.formation){
        lineup[side].formation=bucket.formation;
        formationInput.value=bucket.formation;
      }
      // Limpa escalação anterior do lado antes de preencher
      lineup[side].starters.forEach((s,i)=>{s.jogador_id='';s.numero_camisa=null;s.substituido=false;starterCombos[i].clear(false);starterChecks[i].checked=false;updateRowPlayerMeta(starterRows[i],'',null,{clickableShirt:true})});
      lineup[side].subs.forEach(s=>{s.jogador_id='';s.numero_camisa=null;s.substituido=false});
      subCombos.forEach((c,i)=>{c.clear(false);subChecks[i].checked=false;subChecks[i].disabled=true;updateRowPlayerMeta(subRows[i],'',null,{clickableShirt:true})});
      if(bucket.coach){
        lineup[side].coachId='';
        coachCombo.clear(false);
        updateRowPlayerMeta(coachRowEl,'');
      }
      const missing=[];
      const shirtChanges=[];
      let matchedCount=0, totalCount=0;
      const allPlayerEntries=[...bucket.starters,...bucket.subs];
      const batchMatches=matchLineupBatch(allPlayerEntries,clubId);
      bucket.starters.forEach((entry,idx)=>{
        totalCount++;
        const matched=batchMatches[idx];
        lineup[side].starters[idx].substituido=Boolean(entry.substituido);
        starterChecks[idx].checked=Boolean(entry.substituido);
        if(matched){
          const pastedShirt=parsePasteShirtNumber(entry.camisa);
          const effectiveShirt=pastedShirt??matched.numero_camisa??null;
          lineup[side].starters[idx].jogador_id=matched.id;
          lineup[side].starters[idx].numero_camisa=effectiveShirt;
          const opt=playerOptions(clubId,lineupExcludeSet(side,'starter',idx)).find(o=>o.id===matched.id);
          if(opt)starterCombos[idx].choose(opt,false);
          updateRowPlayerMeta(starterRows[idx],matched.id,effectiveShirt,{clickableShirt:true});
          if(pastedShirt&&normalizeShirtVal(matched.numero_camisa)!==String(pastedShirt)){
            shirtChanges.push({id:`shirt-${++missingEntrySeq}`,side,tipo:'titular',slotIndex:idx,playerId:matched.id,nome:entry.nome,newShirt:pastedShirt});
          }
          matchedCount++;
        }else{
          missing.push({...entry,id:`missing-${++missingEntrySeq}`,clubId,slotIndex:idx});
        }
      });
      syncSubRows(bucket.subs.length,{ignorePending:true});
      bucket.subs.forEach((entry,idx)=>{
        totalCount++;
        const matched=batchMatches[bucket.starters.length+idx];
        if(matched){
          const pastedShirt=parsePasteShirtNumber(entry.camisa);
          const effectiveShirt=pastedShirt??matched.numero_camisa??null;
          lineup[side].subs[idx].jogador_id=matched.id;
          lineup[side].subs[idx].numero_camisa=effectiveShirt;
          lineup[side].subs[idx].substituido=Boolean(entry.substituido);
          subChecks[idx].disabled=false;
          subChecks[idx].checked=Boolean(entry.substituido);
          const opt=playerOptions(clubId,lineupExcludeSet(side,'sub',idx)).find(o=>o.id===matched.id);
          if(opt)subCombos[idx].choose(opt,false);
          updateRowPlayerMeta(subRows[idx],matched.id,effectiveShirt,{clickableShirt:true});
          if(pastedShirt&&normalizeShirtVal(matched.numero_camisa)!==String(pastedShirt)){
            shirtChanges.push({id:`shirt-${++missingEntrySeq}`,side,tipo:'reserva',slotIndex:idx,playerId:matched.id,nome:entry.nome,newShirt:pastedShirt});
          }
          matchedCount++;
        }else{
          missing.push({...entry,id:`missing-${++missingEntrySeq}`,clubId,slotIndex:idx});
        }
      });
      if(bucket.coach){
        totalCount++;
        const matchedCoach=matchLineupPerson(bucket.coach,clubId,new Set());
        if(matchedCoach){
          lineup[side].coachId=matchedCoach.id;
          const opt=coachOptions(clubId).find(o=>o.id===matchedCoach.id);
          if(opt)coachCombo.choose(opt,false);
          updateRowPlayerMeta(coachRowEl,matchedCoach.id);
          matchedCount++;
        }else{
          missing.push({...bucket.coach,id:`missing-${++missingEntrySeq}`,clubId,slotIndex:0});
        }
      }
      syncLineupValidation(bucket.subs.length,{ignorePending:true});
      const hasSideGoals=(bucket.goals?.length||0)>0||(bucket.ownGoals||0)>0;
      if(hasSideGoals||hasScore){
        pendingPastedGoalSpec[side]=hasSideGoals?{
          ownGoals:bucket.ownGoals||0,
          goals:(bucket.goals||[]).map(g=>({autor:g.autor,assistente:g.assistente,scoreKey:g.scoreKey||''}))
        }:null;
        if(hasSideGoals){
          applyPendingPastedGoals(true);
        }else{
          lineup[side].ownGoals=0;
          ownGoalInput.value='0';
          lineup[side].goals=[];
          renderGoalsList();
        }
      }else{
        pendingPastedGoalSpec[side]=null;
      }
      // Guarda o que foi preenchido sem nome exato e grava os vínculos novos.
      const linked=[];
      const collect=(entry,slotIndex,playerId)=>{
        if(!entry||!playerId)return;
        const strict=matchStrictLineupEntry(entry,buildPlayerMatchInfo(data.jogadores.filter(p=>p.clube_id===clubId&&(p.posicao==='Técnico')===(entry.tipo==='tecnico'))));
        const saved=findLinkedPlayer(entry,clubId);
        if(!saved&&strict?.id===playerId)return;
        const filled={...entry,clubId,slotIndex,playerId};
        linked.push(filled);
        if(saved?.id!==playerId)saveLineupLink(filled,playerId);
      };
      bucket.starters.forEach((entry,idx)=>collect(entry,idx,lineup[side].starters[idx].jogador_id));
      bucket.subs.forEach((entry,idx)=>collect(entry,idx,lineup[side].subs[idx].jogador_id));
      collect(bucket.coach,0,lineup[side].coachId);
      return {matchedCount,totalCount,missing,linked,shirtChanges};
    };

    const setClub=newClubId=>{
      if(lineup[side].clubId===newClubId){updateHeader();return}
      lineup[side].clubId=newClubId||'';
      pendingPastedGoalSpec[side]=null;
      unidentifiedLineupEntries=unidentifiedLineupEntries.filter(e=>e.side!==side);
      detectedShirtChanges=detectedShirtChanges.filter(e=>e.side!==side);
      linkedLineupEntries=linkedLineupEntries.filter(e=>e.side!==side);
      renderMissingLineupPanel();
      renderShirtChangesPanel();
      lineup[side].starters.forEach((s,i)=>{s.jogador_id='';s.numero_camisa=null;s.substituido=false;starterCombos[i].clear(false);starterChecks[i].checked=false;updateRowPlayerMeta(starterRows[i],'',null,{clickableShirt:true})});
      lineup[side].subs.forEach(s=>{s.jogador_id='';s.numero_camisa=null;s.substituido=false});
      subCombos.forEach((c,i)=>{c.clear(false);subChecks[i].checked=false;subChecks[i].disabled=true;updateRowPlayerMeta(subRows[i],'',null,{clickableShirt:true})});
      syncSubRows();
      const autoCoachId=defaultCoachForClub(lineup[side].clubId);
      lineup[side].coachId=autoCoachId;
      if(autoCoachId){
        const opt=coachOptions(lineup[side].clubId).find(c=>c.id===autoCoachId);
        if(opt)coachCombo.choose(opt,false);
        else{lineup[side].coachId='';coachCombo.clear(false)}
      }else{
        coachCombo.clear(false);
      }
      updateRowPlayerMeta(coachRowEl,lineup[side].coachId);
      lineup[side].goals.forEach(g=>{g.autor_id='';g.assistente_id=''});
      updateHeader();
      renderGoalsList();
      if(lineup[side].clubId)ensureClubPlayerImages(lineup[side].clubId);
    };

    const setIgnoredState=(ignoredName,campLabel='',reason='unregistered')=>{
      const isNoSquad=reason==='no_squad'&&Boolean(lineup[side].clubId);
      const isUnreg=reason==='unregistered'&&Boolean(!lineup[side].clubId&&ignoredName);
      const active=isNoSquad||isUnreg;
      panelEl.classList.toggle('is-ignored',active);
      newPlayerBtn.hidden=isUnreg;
      lineupBodyEl.hidden=active;
      ignoredBoxEl.hidden=!active;
      if(isUnreg){
        titleEl.innerHTML=`<div><small>${sideLabel} · clube não cadastrado</small><h3>${esc(ignoredName)}</h3></div>`;
        ignoredBoxEl.innerHTML=`<strong>Escalação ignorada</strong><p><strong>${esc(ignoredName)}</strong> não está cadastrado em Clubes. Apenas o nome encontrado e o placar serão registrados para este lado${isHome&&campOnlySquadLineups(f.elements.namedItem('campeonato_id')?.value)?' (e o estádio também pode ser preenchido apenas pelo nome, sem buscar cadastro)':''}. Se o clube existir no cadastro com outro nome, selecione-o no campo ${sideLabel} acima.</p>`;
      }else if(isNoSquad){
        updateHeader();
        const clubObj=get('clubes',lineup[side].clubId);
        ignoredBoxEl.innerHTML=`<strong>Escalação ignorada (sem elenco cadastrado)</strong><p>Este campeonato busca escalações somente dos clubes que possuírem elenco cadastrado, e <strong>${esc(clubObj?.nome||sideLabel)}</strong> não possui jogadores cadastrados${isHome?' (o estádio informado também será aceito pelo nome caso não tenha cadastro)':''}.</p>`;
      }else{
        ignoredBoxEl.innerHTML='';
        updateHeader();
      }
      if(active){
        const hadMissing=unidentifiedLineupEntries.some(e=>e.side===side);
        if(hadMissing){
          unidentifiedLineupEntries=unidentifiedLineupEntries.filter(e=>e.side!==side);
          renderMissingLineupPanel();
        }
        const hadShirt=detectedShirtChanges.some(e=>e.side===side);
        if(hadShirt){
          detectedShirtChanges=detectedShirtChanges.filter(e=>e.side!==side);
          renderShirtChangesPanel();
        }
      }
    };

    const focusFirstPendingGoal=()=>{
      if(!sideRequiresLineup(f.elements.namedItem('campeonato_id')?.value,lineup[side].clubId))return false;
      const idx=lineup[side].goals.findIndex(g=>!g.autor_id);
      if(idx<0)return false;
      const input=goalCombos[idx]?.input;
      if(!input)return false;
      input.focus();
      input.scrollIntoView?.({block:'nearest',behavior:'smooth'});
      return true;
    };
    const focusFirstGoal=()=>{
      if(!sideRequiresLineup(f.elements.namedItem('campeonato_id')?.value,lineup[side].clubId))return false;
      const input=goalCombos[0]?.input;
      if(!input)return false;
      input.focus();
      input.scrollIntoView?.({block:'nearest',behavior:'smooth'});
      return true;
    };

    updateHeader();
    renderGoalsList();
    if(lineup[side].clubId)ensureClubPlayerImages(lineup[side].clubId);
    sideControllers[side]={setClub,setIgnoredState,renderGoalsList,syncLineupValidation,syncSubRows,assignSlot,applyParsedSide,applyPendingPastedGoals,focusFirstPendingGoal,focusFirstGoal};
  }

  setupTeamPanel('casa');
  setupTeamPanel('fora');

  let activePastedStadiumRaw=(isBatchMode?(activeBatchItem.estadioRaw||''):'').trim();
  const stadiumFieldWrap=form.querySelector('.stadium-field');
  const newStadiumBtn=form.querySelector('[data-new-stadium]');
  const pastedStadiumHintEl=form.querySelector('[data-pasted-stadium-hint]');
  const isCurrentCampSquadOnly=()=>campOnlySquadLineups(get('campeonatos',f.elements.namedItem('campeonato_id')?.value));
  const isUnregisteredHomeStadiumMode=()=>{
    if(!isCurrentCampSquadOnly())return false;
    const homeId=f.elements.namedItem('casa_id')?.value||'';
    if(homeId)return false;
    const homeText=f.querySelector('[data-key="casa_id"] input[type="text"]')?.value.trim()||'';
    return Boolean(homeText||(!x.estadio_id&&x.estadio_nome));
  };
  const isHomeNoSquadFreeStadiumMode=()=>{
    if(!isCurrentCampSquadOnly())return false;
    const homeId=f.elements.namedItem('casa_id')?.value||'';
    return Boolean(homeId&&!clubHasRegisteredSquad(homeId));
  };
  const isFreeStadiumAllowed=()=>isUnregisteredHomeStadiumMode()||isHomeNoSquadFreeStadiumMode();
  const syncPastedStadiumHint=()=>{
    if(stadiumFieldWrap)stadiumFieldWrap.classList.toggle('is-free-stadium',isFreeStadiumAllowed()&&!stadium?.hidden?.value);
    if(!pastedStadiumHintEl)return;
    if(isUnregisteredHomeStadiumMode()){
      pastedStadiumHintEl.textContent='';
      pastedStadiumHintEl.classList.remove('is-info');
      pastedStadiumHintEl.hidden=true;
      return;
    }
    if(isHomeNoSquadFreeStadiumMode()){
      const freeName=!stadium?.hidden?.value?(stadium?.input?.value.trim()||''):'';
      if(freeName){
        pastedStadiumHintEl.textContent=`Estádio sem cadastro — será salvo como "${freeName}" (ou selecione um estádio cadastrado).`;
        pastedStadiumHintEl.classList.add('is-info');
        pastedStadiumHintEl.hidden=false;
      }else{
        pastedStadiumHintEl.textContent='';
        pastedStadiumHintEl.classList.remove('is-info');
        pastedStadiumHintEl.hidden=true;
      }
      return;
    }
    pastedStadiumHintEl.classList.remove('is-info');
    if(activePastedStadiumRaw&&!stadium.hidden.value){
      pastedStadiumHintEl.textContent=`Coleta: "${activePastedStadiumRaw}" (não encontrado — selecione para vincular ou clique em + Cadastrar)`;
      pastedStadiumHintEl.hidden=false;
    }else{
      pastedStadiumHintEl.textContent='';
      pastedStadiumHintEl.hidden=true;
    }
  };
  const rememberStadiumAliasIfNeeded=stadiumId=>{
    if(!stadiumId||!activePastedStadiumRaw)return;
    saveStadiumAlias(activePastedStadiumRaw,stadiumId);
    if(isBatchMode&&activeBatch){
      const key=normalizePlayerKey(activePastedStadiumRaw);
      if(key){
        if(!activeBatch.stadiumAliases)activeBatch.stadiumAliases={};
        activeBatch.stadiumAliases[key]=stadiumId;
      }
    }
  };
  let stadium=bindCombo(form,'estadio_id',()=>options('estadios'),id=>{
    rememberStadiumAliasIfNeeded(id);
    syncPastedStadiumHint();
    preview();
  },false,{
    allowFreeText:isFreeStadiumAllowed,
    disableSearch:isUnregisteredHomeStadiumMode,
    freeTextHint:txt=>`Estádio sem cadastro · será salvo como "${txt}"`,
    onTextChange:()=>{syncPastedStadiumHint();preview()},
    advance:()=>{
      if(publicInput.value.trim())posCasaInput.focus();
      else publicInput.focus();
    },
    onClear:()=>{syncPastedStadiumHint();preview()}
  });
  const syncStadiumMode=()=>{
    const unregHome=isUnregisteredHomeStadiumMode();
    const allowFree=isFreeStadiumAllowed();
    if(newStadiumBtn)newStadiumBtn.hidden=unregHome;
    if(unregHome){
      if(stadium.hidden.value){
        stadium.hidden.value='';
        stadium.input.value=activePastedStadiumRaw||'';
      }else if(!stadium.input.value.trim()&&activePastedStadiumRaw){
        stadium.setFreeText(activePastedStadiumRaw);
      }
      stadium.input.placeholder='Nome do estádio (sem buscar cadastro)';
      stadium.input.setCustomValidity('');
      stadium.close();
    }else if(allowFree){
      if(!stadium.hidden.value&&!stadium.input.value.trim()&&activePastedStadiumRaw){
        const matched=matchStadiumByPastedName(activePastedStadiumRaw,options('estadios'),isBatchMode?activeBatch?.stadiumAliases:null);
        if(matched)stadium.choose(matched,false);
        else stadium.setFreeText(activePastedStadiumRaw);
      }
      stadium.input.placeholder='Digite para pesquisar ou informe o nome';
      stadium.input.setCustomValidity('');
    }else{
      stadium.input.placeholder='Digite para pesquisar';
      if(!stadium.hidden.value&&stadium.input.value.trim()){
        stadium.clear(false);
      }
    }
    syncPastedStadiumHint();
    preview();
  };
  syncPastedStadiumHint();
  function autoStadium(homeId){
    if(isUnregisteredHomeStadiumMode()){syncStadiumMode();return}
    if(activePastedStadiumRaw){syncPastedStadiumHint();preview();return}
    if(!homeId){stadium.clear(false);preview();return}
    const current=get('estadios',stadium.hidden.value);
    if(current&&stadiumClubIds(current).includes(homeId)){preview();return}
    const list=data.estadios.filter(s=>stadiumClubIds(s).includes(homeId));
    const previous=data.jogos.filter(j=>j.casa_id===homeId&&list.some(s=>s.id===j.estadio_id)).sort((a,b)=>b.data.localeCompare(a.data)||a.id.localeCompare(b.id))[0];
    const candidate=list.length===1?list[0]:previous?list.find(s=>s.id===previous.estadio_id):null;
    if(candidate)stadium.choose(options('estadios').find(s=>s.id===candidate.id));
    else stadium.clear(false);
    preview();
  }
  let automaticAway=false;
  function selectOnlyAway(){
    const {camp,round,day}=scope();
    if(!camp||!round.trim()||!day||!homeCombo.hidden.value||awayCombo.hidden.value)return;
    if(campAllowsUnregisteredClub(get('campeonatos',camp)))return;
    const eligible=clubChoices(homeCombo.hidden.value);
    if(eligible.length===1){
      automaticAway=awayCombo.choose(eligible[0]);
      if(automaticAway)sideControllers.fora.setClub(awayCombo.hidden.value);
    }
  }
  const posCasaInput=f.elements.namedItem('posicao_casa');
  const posForaInput=f.elements.namedItem('posicao_fora');
  const posConflictInline=form.querySelector('#position-conflict-inline');
  const checkPositionConflictsUI=()=>{
    const v=values();
    const campObj=get('campeonatos',v.campeonato_id);
    const campFormat=normalizeCampFormat(campObj?.formato);
    const isFlexiblePositions=campFormat==='mata_mata'||campFormat==='misto';
    const casaId=v.casa_id||null, foraId=v.fora_id||null;
    const casaNomeUnreg=casaId?'':(f.querySelector('[data-key="casa_id"] input[type="text"]')?.value.trim()||'');
    const foraNomeUnreg=foraId?'':(f.querySelector('[data-key="fora_id"] input[type="text"]')?.value.trim()||'');
    const maxPos=championshipClubLimit(v.campeonato_id,v.data,{
      casa_id:casaId,
      fora_id:foraId,
      casa_nome:casaNomeUnreg,
      fora_nome:foraNomeUnreg,
      editId:activeEditId
    });
    posCasaInput.max=maxPos?String(maxPos):'';
    posForaInput.max=maxPos?String(maxPos):'';
    if(isFlexiblePositions){
      const ph=maxPos?`Opcional (1 a ${maxPos})`:'Opcional';
      posCasaInput.placeholder=ph;
      posForaInput.placeholder=ph;
    }else{
      posCasaInput.placeholder=maxPos?`Ex.: 4 (1 a ${maxPos})`:'Ex.: 4';
      posForaInput.placeholder=maxPos?`Ex.: 12 (1 a ${maxPos})`:'Ex.: 12';
    }
    const res=findPositionConflictsForGame({
      campeonato_id:v.campeonato_id,
      data:v.data,
      rodada:v.rodada,
      casa_id:v.casa_id,
      fora_id:v.fora_id,
      posicao_casa:v.posicao_casa,
      posicao_fora:v.posicao_fora,
      editId:activeEditId
    });
    const casaOverMax=Boolean(maxPos!==null&&res.posCasa!==null&&res.posCasa>maxPos);
    const foraOverMax=Boolean(maxPos!==null&&res.posFora!==null&&res.posFora>maxPos);
    const casaBad=casaOverMax||res.sameGame||res.entries.some(c=>c.side==='casa');
    const foraBad=foraOverMax||res.sameGame||res.entries.some(c=>c.side==='fora');
    posCasaInput.classList.toggle('input-error',casaBad);
    posForaInput.classList.toggle('input-error',foraBad);
    if(!casaOverMax&&!foraOverMax&&!res.sameGame&&!res.entries.length){
      posConflictInline.hidden=true;
      posConflictInline.innerHTML='';
      return {...res,maxPos,casaOverMax,foraOverMax};
    }
    const msgs=[];
    const campName=name('campeonatos',v.campeonato_id);
    if(casaOverMax){
      msgs.push(`A posição do mandante (${res.posCasa}º) não pode ser maior que o número de clubes do campeonato ${campName} (${maxPos}).`);
    }
    if(foraOverMax){
      msgs.push(`A posição do visitante (${res.posFora}º) não pode ser maior que o número de clubes do campeonato ${campName} (${maxPos}).`);
    }
    if(res.sameGame){
      msgs.push(`Mandante e visitante não podem ocupar a mesma posição (${res.posCasa}º) na mesma partida.`);
    }
    for(const c of res.entries){
      const sideLabel=c.side==='casa'?'Mandante':'Visitante';
      const otherClubLabel=c.otherClubId?name('clubes',c.otherClubId):gameClubName(c.otherGame,c.otherSide);
      msgs.push(`${sideLabel} na posição ${c.pos}º conflita com ${otherClubLabel} (${c.pos}º) na rodada ${c.round} (${campName} · ${c.season}).`);
    }
    const byGame=new Map();
    for(const c of res.entries){
      if(!byGame.has(c.otherGame.id))byGame.set(c.otherGame.id,{game:c.otherGame,focusField:c.otherSide==='casa'?'posicao_casa':'posicao_fora',pos:c.pos});
    }
    const linksHtml=byGame.size
      ?`<div class="position-conflict-links">${[...byGame.values()].map(item=>{
        const g=item.game;
        const label=`Editar ${gameClubName(g,'casa')} x ${gameClubName(g,'fora')} (${date(g.data)} · ${item.pos}º)`;
        if(g._pending)return `<span class="conflict-edit-link">Salvando… ${esc(label)}</span>`;
        return `<a class="conflict-edit-link" href="${editGameHref(g.id)}" data-edit-game="${esc(g.id)}" data-focus-pos="${esc(item.focusField)}">${esc(label)}</a>`;
      }).join('')}</div>`
      :'';
    posConflictInline.innerHTML=msgs.map(m=>`<p>${esc(m)}</p>`).join('')+linksHtml;
    posConflictInline.hidden=false;
    bindConflictEditLinks(posConflictInline);
    return {...res,maxPos,casaOverMax,foraOverMax};
  };
  const phasesDatalist=form.querySelector('#phases-list');
  const syncPhasesDatalist=()=>{
    if(!phasesDatalist)return;
    const campId=campCombo.hidden.value;
    const gameDate=f.elements.namedItem('data').value;
    const rule=getChampionshipPhaseRule(campId,gameDate);
    phasesDatalist.innerHTML=(rule?.fases||[]).map(ph=>`<option value="${esc(ph)}">`).join('');
  };
  let tryApplyBatchSide=()=>{};
  let updateBatchLineupStatusSummary=()=>{};
  const batchAppliedSides={casa:false,fora:false};
  const batchParsedSides=isBatchMode
    ? {
        casa:(activeBatchItem.parsed.sides.casa.starters.length||activeBatchItem.parsed.sides.casa.subs.length||activeBatchItem.parsed.sides.casa.coach)?activeBatchItem.parsed.sides.casa:null,
        fora:(activeBatchItem.parsed.sides.fora.starters.length||activeBatchItem.parsed.sides.fora.subs.length||activeBatchItem.parsed.sides.fora.coach)?activeBatchItem.parsed.sides.fora:null
      }
    : {casa:null,fora:null};
  const currentCampAllowsUnregistered=()=>campAllowsUnregisteredClub(get('campeonatos',campCombo?.hidden.value));
  const isSideIgnored=side=>{
    const campObj=get('campeonatos',campCombo?.hidden.value);
    const thisId=side==='casa'?homeCombo.hidden.value:awayCombo.hidden.value;
    const thisText=(side==='casa'?homeCombo.input.value:awayCombo.input.value).trim();
    if(campOnlySquadLineups(campObj)){
      if(thisId)return !clubHasRegisteredSquad(thisId);
      return Boolean(thisText);
    }
    if(!campAllowsUnregisteredClub(campObj))return false;
    return Boolean(!thisId&&thisText);
  };
  const syncIgnoredPanels=()=>{
    const campObj=get('campeonatos',campCombo?.hidden.value);
    const squadOnly=campOnlySquadLineups(campObj);
    const flexible=campAllowsUnregisteredClub(campObj);
    const campLabel=campObj?campFormatLabel(campObj):'';
    for(const side of ['casa','fora']){
      const comboRef=side==='casa'?homeCombo:awayCombo;
      const clubId=comboRef.hidden.value;
      const freeName=comboRef.input.value.trim();
      if(squadOnly&&clubId&&!clubHasRegisteredSquad(clubId)){
        sideControllers[side].setIgnoredState(name('clubes',clubId),campLabel,'no_squad');
      }else if(flexible&&!clubId&&freeName){
        sideControllers[side].setIgnoredState(freeName,campLabel,'unregistered');
      }else{
        sideControllers[side].setIgnoredState('',campLabel,'');
      }
    }
  };
  function refreshClubSelections(){
    syncPhasesDatalist();
    if(isBatchMode&&activeBatchItem?.rodadaRaw){
      const rodadaInput=f.elements.namedItem('rodada');
      const curCampId=campCombo?.hidden.value||'';
      const resolvedRound=matchPastedRoundToCamp(activeBatchItem.rodadaRaw,curCampId,f.elements.namedItem('data')?.value||activeBatchItem.data);
      const curVal=(rodadaInput?.value||'').trim();
      const rawFallback=matchPastedRoundToCamp(activeBatchItem.rodadaRaw,'',activeBatchItem.data);
      if(rodadaInput&&resolvedRound&&(!curVal||curVal===rawFallback||curVal===activeBatchItem.rodadaRaw)){
        rodadaInput.value=resolvedRound;
      }
    }
    const oldHome=homeCombo.hidden.value, oldAway=awayCombo.hidden.value;
    if(automaticAway){awayCombo.clear(false);automaticAway=false;}
    homeCombo.validateSelection();awayCombo.validateSelection();
    if(isBatchMode){
      const campObjNow=get('campeonatos',campCombo?.hidden.value);
      const campClubs=clubChoices(awayCombo.hidden.value);
      if(!homeCombo.hidden.value&&(activeBatchItem.casaRaw||batchParsedSides.casa)){
        const mh=matchBatchClubName([activeBatchItem.casaRaw,batchParsedSides.casa?.clubName],campClubs,campClubs,activeBatch.clubAliases,{camp:campObjNow});
        if(mh){homeCombo.choose(mh,false);awayCombo.validateSelection()}
      }
      if(!awayCombo.hidden.value&&(activeBatchItem.foraRaw||batchParsedSides.fora)){
        const awayOpts=clubChoices(homeCombo.hidden.value);
        const ma=matchBatchClubName([activeBatchItem.foraRaw,batchParsedSides.fora?.clubName],awayOpts,awayOpts,activeBatch.clubAliases,{camp:campObjNow});
        if(ma){automaticAway=false;awayCombo.choose(ma,false);homeCombo.validateSelection()}
      }
      if(isCurrentCampSquadOnly()){
        if(!homeCombo.hidden.value&&!homeCombo.input.value.trim()){
          const rawHome=(activeBatchItem.casaRaw||batchParsedSides.casa?.clubName||'').trim();
          if(rawHome)homeCombo.setFreeText(rawHome);
        }
        if(!awayCombo.hidden.value&&!awayCombo.input.value.trim()){
          const rawAway=(activeBatchItem.foraRaw||batchParsedSides.fora?.clubName||'').trim();
          if(rawAway)awayCombo.setFreeText(rawAway);
        }
      }else if(currentCampAllowsUnregistered()){
        if(homeCombo.hidden.value&&!awayCombo.hidden.value&&!awayCombo.input.value.trim()){
          const rawAway=(activeBatchItem.foraRaw||batchParsedSides.fora?.clubName||'').trim();
          if(rawAway)awayCombo.setFreeText(rawAway);
        }else if(awayCombo.hidden.value&&!homeCombo.hidden.value&&!homeCombo.input.value.trim()){
          const rawHome=(activeBatchItem.casaRaw||batchParsedSides.casa?.clubName||'').trim();
          if(rawHome)homeCombo.setFreeText(rawHome);
        }
      }
    }
    if(oldHome!==homeCombo.hidden.value){if(!activePastedStadiumRaw&&!isFreeStadiumAllowed())stadium.clear(false);if(automaticAway){awayCombo.clear(false);automaticAway=false;}}
    if(!awayCombo.hidden.value)automaticAway=false;
    if(!activeEditId&&!isBatchMode)selectOnlyAway();
    if(oldHome!==homeCombo.hidden.value){
      batchAppliedSides.casa=false;
      sideControllers.casa.setClub(homeCombo.hidden.value);
      if(homeCombo.hidden.value){autoStadium(homeCombo.hidden.value);tryApplyBatchSide('casa')}
    }else if(isBatchMode&&homeCombo.hidden.value&&!batchAppliedSides.casa){
      tryApplyBatchSide('casa');
    }
    if(oldAway!==awayCombo.hidden.value){
      batchAppliedSides.fora=false;
      sideControllers.fora.setClub(awayCombo.hidden.value);
      if(awayCombo.hidden.value)tryApplyBatchSide('fora');
    }else if(isBatchMode&&awayCombo.hidden.value&&!batchAppliedSides.fora){
      tryApplyBatchSide('fora');
    }
    syncIgnoredPanels();
    syncStadiumMode();
    if(isBatchMode)updateBatchLineupStatusSummary();
    preview();
    checkPositionConflictsUI();
  }
  const campCombo=bindCombo(form,'campeonato_id',options('campeonatos'),()=>{
    if(isBatchMode&&campCombo.hidden.value)activeBatch.lastCampId=campCombo.hidden.value;
    refreshClubSelections();
  },false,{onClear:refreshClubSelections});
  if(usePins){
    for(const key of ['data','campeonato_id','rodada']){
      const button=form.querySelector(`[data-pin="${key}"]`), input=key==='campeonato_id'?campCombo.input:f.elements.namedItem(key);
      if(!button||!input)continue;
      const refresh=()=>{
        const isCurrentPinned=Boolean(pins[key]&&(key!=='campeonato_id'||!campCombo.hidden.value||pins[key]===campCombo.hidden.value));
        input.readOnly=isCurrentPinned;
        if(isCurrentPinned)input.tabIndex=-1;else input.removeAttribute('tabindex');
        button.setAttribute('aria-pressed',String(isCurrentPinned));
        button.textContent=isCurrentPinned?'Fixado · soltar':'Fixar';
        button.title=isCurrentPinned?'Desafixar para alterar o campo':'Manter o valor nos próximos jogos';
        if(isCurrentPinned&&key==='campeonato_id')form.querySelector('[data-key="campeonato_id"] .combo-options').hidden=true;
      };
      button.onclick=()=>{
        const isCurrentPinned=Boolean(pins[key]&&(key!=='campeonato_id'||!campCombo.hidden.value||pins[key]===campCombo.hidden.value));
        if(isCurrentPinned){pins[key]=''}
        else{
          const value=key==='campeonato_id'?campCombo.hidden.value:input.value.trim();
          if(!value){notify(key==='campeonato_id'?'Selecione um campeonato antes de fixar.':key==='data'?'Informe a data antes de fixar.':'Informe a rodada antes de fixar.',true);return}
          pins[key]=value;
          if(key!=='campeonato_id')input.value=value;
          if(isBatchMode){
            if(key==='campeonato_id')activeBatch.lastCampId=value;
            if(key==='rodada')activeBatch.lastRodada=value;
          }
        }
        try{storePins(pins)}catch(e){notify('Não foi possível guardar a fixação neste navegador.',true)}
        refresh();
      };
      refresh();
    }
  }
  const scope=()=>({camp:campCombo.hidden.value,round:f.elements.namedItem('rodada').value,day:f.elements.namedItem('data').value});
  const clubChoices=opponent=>{const {camp,round,day}=scope();return gameClubOptions(camp,opponent,round,day,activeEditId)};
  const rememberBatchClubAlias=(side,clubId)=>{
    if(!isBatchMode||!clubId)return;
    const rawList=side==='casa'
      ? [activeBatchItem.casaRaw,batchParsedSides.casa?.clubName]
      : [activeBatchItem.foraRaw,batchParsedSides.fora?.clubName];
    for(const raw of rawList){
      const key=normalizePlayerKey(raw);
      if(key)activeBatch.clubAliases[key]=clubId;
    }
  };
  const homeCombo=bindCombo(form,'casa_id',()=>clubChoices(awayCombo.hidden.value),id=>{
    batchAppliedSides.casa=false;
    awayCombo.validateSelection();
    sideControllers.casa.setClub(id);
    syncIgnoredPanels();
    syncStadiumMode();
    autoStadium(id);
    if(isBatchMode&&id){rememberBatchClubAlias('casa',id);tryApplyBatchSide('casa')}
    if(!isBatchMode)selectOnlyAway();
    if(isBatchMode)updateBatchLineupStatusSummary();
    preview();
    checkPositionConflictsUI();
  },false,{
    allowFreeText:currentCampAllowsUnregistered,
    freeTextHint:txt=>`Clube sem cadastro · será usado "${txt}"`,
    onTextChange:()=>{syncIgnoredPanels();syncStadiumMode();if(isBatchMode)updateBatchLineupStatusSummary();preview();checkPositionConflictsUI()},
    advance:()=>f.elements.namedItem('gols_casa').focus(),
    onClear:()=>{batchAppliedSides.casa=false;if(!activePastedStadiumRaw&&!isFreeStadiumAllowed())stadium.clear(false);if(automaticAway){awayCombo.clear(false);automaticAway=false;}awayCombo.validateSelection();sideControllers.casa.setClub('');sideControllers.fora.setClub(awayCombo.hidden.value);syncIgnoredPanels();syncStadiumMode();if(isBatchMode)updateBatchLineupStatusSummary();preview();checkPositionConflictsUI()}
  });
  const awayCombo=bindCombo(form,'fora_id',()=>clubChoices(homeCombo.hidden.value),id=>{
    batchAppliedSides.fora=false;
    automaticAway=false;
    homeCombo.validateSelection();
    sideControllers.fora.setClub(id);
    if(isBatchMode&&id){rememberBatchClubAlias('fora',id);tryApplyBatchSide('fora')}
    syncIgnoredPanels();
    if(isBatchMode)updateBatchLineupStatusSummary();
    preview();
    checkPositionConflictsUI();
  },false,{
    allowFreeText:currentCampAllowsUnregistered,
    freeTextHint:txt=>`Clube sem cadastro · será usado "${txt}"`,
    onTextChange:()=>{syncIgnoredPanels();if(isBatchMode)updateBatchLineupStatusSummary();preview();checkPositionConflictsUI()},
    advance:()=>{
      if(isFreeStadiumAllowed()){
        if(!stadium.hidden.value&&!stadium.input.value.trim()&&!activePastedStadiumRaw&&homeCombo.hidden.value)autoStadium(homeCombo.hidden.value);
        if(stadium.hidden.value||stadium.input.value.trim()){
          if(publicInput.value.trim())posCasaInput.focus();
          else publicInput.focus();
        }else stadium.input.focus();
        return;
      }
      if(!stadium.hidden.value&&!activePastedStadiumRaw)autoStadium(homeCombo.hidden.value);
      if(stadium.hidden.value&&capacity(values())){
        if(publicInput.value.trim())posCasaInput.focus();
        else publicInput.focus();
      }else stadium.input.focus();
    },
    onClear:()=>{batchAppliedSides.fora=false;automaticAway=false;homeCombo.validateSelection();sideControllers.fora.setClub('');syncIgnoredPanels();if(isBatchMode)updateBatchLineupStatusSummary();preview();checkPositionConflictsUI()}
  });
  if(!x.casa_id&&x.casa_nome&&(!isBatchMode||isCurrentCampSquadOnly()||(currentCampAllowsUnregistered()&&x.fora_id)))homeCombo.setFreeText(x.casa_nome);
  if(!x.fora_id&&x.fora_nome&&(!isBatchMode||isCurrentCampSquadOnly()||(currentCampAllowsUnregistered()&&x.casa_id)))awayCombo.setFreeText(x.fora_nome);
  syncIgnoredPanels();
  syncStadiumMode();
  if(!x.estadio_id&&x.estadio_nome&&isFreeStadiumAllowed())stadium.setFreeText(x.estadio_nome);
  syncPastedStadiumHint();
  syncPhasesDatalist();
  if((activeFutureGameId||isBatchMode)&&x.casa_id&&!stadium.hidden.value&&!activePastedStadiumRaw)autoStadium(x.casa_id);
  f.elements.namedItem('data').addEventListener('change',syncPhasesDatalist);
  f.elements.namedItem('gols_fora').addEventListener('keydown',e=>{
    if(e.key!=='Tab'||e.shiftKey||(!awayCombo.hidden.value&&!(currentCampAllowsUnregistered()&&awayCombo.input.value.trim())))return;
    if(isFreeStadiumAllowed()){
      if(!stadium.hidden.value&&!stadium.input.value.trim()&&!activePastedStadiumRaw&&homeCombo.hidden.value)autoStadium(homeCombo.hidden.value);
      e.preventDefault();
      if(stadium.hidden.value||stadium.input.value.trim()){
        if(publicInput.value.trim())posCasaInput.focus();
        else publicInput.focus();
      }else stadium.input.focus();
      return;
    }
    if(!stadium.hidden.value&&!activePastedStadiumRaw)autoStadium(homeCombo.hidden.value);
    e.preventDefault();
    if(stadium.hidden.value&&capacity(values())){
      if(publicInput.value.trim())posCasaInput.focus();
      else publicInput.focus();
    }else stadium.input.focus();
  });
  f.elements.namedItem('gols_casa').addEventListener('input',()=>{sideControllers.casa.renderGoalsList();preview()});
  f.elements.namedItem('gols_casa').addEventListener('change',()=>{sideControllers.casa.renderGoalsList();preview()});
  f.elements.namedItem('gols_fora').addEventListener('input',()=>{sideControllers.fora.renderGoalsList();preview()});
  f.elements.namedItem('gols_fora').addEventListener('change',()=>{sideControllers.fora.renderGoalsList();preview()});
  form.querySelector('[data-new-stadium]').onclick=()=>openStadiumDialog(homeCombo.hidden.value,campCombo.hidden.value,row=>{
    stadium.choose(options('estadios').find(option=>option.id===row.id));
    rememberStadiumAliasIfNeeded(row.id);
    syncPastedStadiumHint();
    preview();notify('Estádio cadastrado e selecionado.');
    if(publicInput.value.trim())posCasaInput.focus();
    else publicInput.focus();
  },{nome:activePastedStadiumRaw});
  if(!activeEditId&&homeCombo.hidden.value&&!stadium.hidden.value&&!activePastedStadiumRaw)autoStadium(homeCombo.hidden.value);
  f.elements.namedItem('rodada').addEventListener('input',refreshClubSelections);
  f.elements.namedItem('rodada').addEventListener('change',refreshClubSelections);
  f.elements.namedItem('data').addEventListener('input',refreshClubSelections);
  f.elements.namedItem('data').addEventListener('change',refreshClubSelections);
  posCasaInput.addEventListener('input',checkPositionConflictsUI);
  posCasaInput.addEventListener('change',checkPositionConflictsUI);
  posForaInput.addEventListener('input',checkPositionConflictsUI);
  posForaInput.addEventListener('change',checkPositionConflictsUI);
  posForaInput.addEventListener('keydown',e=>{
    if(e.key!=='Tab'||e.shiftKey)return;
    const focused=
      sideControllers.casa?.focusFirstPendingGoal()
      || sideControllers.fora?.focusFirstPendingGoal()
      || sideControllers.casa?.focusFirstGoal()
      || sideControllers.fora?.focusFirstGoal();
    if(focused){e.preventDefault();return}
    const hasAutoLineup=
      lineup.casa.starters.some(s=>s.jogador_id)
      || lineup.fora.starters.some(s=>s.jogador_id);
    if(hasAutoLineup){
      const submitBtn=form.querySelector('button[type="submit"]');
      if(submitBtn){e.preventDefault();submitBtn.focus();submitBtn.scrollIntoView?.({block:'nearest',behavior:'smooth'})}
    }
  });
  f.oninput=preview;
  preview();
  checkPositionConflictsUI();
  form.querySelector('[data-cancel]').addEventListener('click',exitToGames);

  let currentPasteMode=initialMode;
  const lineupTitleEl=form.querySelector('[data-lineup-title]');
  const lineupDescEl=form.querySelector('[data-lineup-desc]');
  const applyPasteModeUI=mode=>{
    currentPasteMode=mode==='batch'?'batch':'single';
    form.querySelectorAll('[data-lineup-mode]').forEach(btn=>{
      const active=btn.dataset.lineupMode===currentPasteMode;
      btn.classList.toggle('active',active);
      btn.setAttribute('aria-selected',String(active));
    });
    if(currentPasteMode==='batch'){
      if(lineupTitleEl)lineupTitleEl.textContent='Colar escalações de todos os jogos';
      if(lineupDescEl)lineupDescEl.innerHTML='Cole várias partidas de uma vez, começando cada jogo com <strong>Data · Casa · Fora · Estádio · Público · Fase (opcional)</strong> seguido das linhas da escalação — e, opcionalmente, linhas de <strong>Gol / Gol contra / Assistência</strong> para preencher placar, autores e assistentes automaticamente.';
      lineupPasteEl.rows=6;
      lineupPasteEl.placeholder='21/03/2026\tSão Paulo FC\tSE Palmeiras\tMorumBIS\t54.210\nSão Paulo FC\tCasa\t4-3-1-2\tTitular\t23\tRafael\tNão\thttps://...\n...\n22/03/2026\tSC Corinthians\tCR Flamengo\tNeo Química Arena\t41.896\nSC Corinthians\tCasa\t4-3-1-2\tTitular\t1\tHugo Souza\tNão\thttps://...';
      lineupProcessBtn.textContent='Iniciar sequência de jogos';
    }else{
      if(lineupTitleEl)lineupTitleEl.textContent='Colar escalação da partida';
      if(lineupDescEl)lineupDescEl.innerHTML='Cole as linhas com clube, lado (Casa/Fora), formação, função (Titular, Reserva, Técnico), camisa, nome e substituição. Aceita também linhas opcionais de <strong>Gol / Gol contra / Assistência</strong> (preenchendo placar e autores automaticamente) e cabeçalho <strong>Data · Casa · Fora · Estádio · Público · Fase (opcional)</strong> (vários jogos iniciam a sequência).';
      lineupPasteEl.rows=4;
      lineupPasteEl.placeholder='Cole as linhas da escalação aqui (uma por linha)\nEx.: 21/03/2026\tSão Paulo FC\tSE Palmeiras\tMorumBIS\t54.210\nSão Paulo FC\tCasa\t4-3-1-2\tTitular\t23\tRafael\tNão\thttps://...';
      lineupProcessBtn.textContent='Processar escalação';
    }
  };
  if(showModeToggle){
    form.querySelectorAll('[data-lineup-mode]').forEach(btn=>{
      btn.onclick=()=>{
        applyPasteModeUI(btn.dataset.lineupMode);
        lineupPasteEl.focus();
      };
    });
    applyPasteModeUI(initialMode);
  }

  const getBatchIgnoredSides=()=>{
    if(!isBatchMode)return [];
    if(isCurrentCampSquadOnly()){
      const res=[];
      if(!sideRequiresLineup(campCombo?.hidden.value,homeCombo.hidden.value))res.push('casa');
      if(!sideRequiresLineup(campCombo?.hidden.value,awayCombo.hidden.value))res.push('fora');
      return res;
    }
    if(!currentCampAllowsUnregistered())return [];
    const hasHome=Boolean(homeCombo.hidden.value), hasAway=Boolean(awayCombo.hidden.value);
    if(hasHome&&!hasAway)return ['fora'];
    if(!hasHome&&hasAway)return ['casa'];
    return [];
  };
  updateBatchLineupStatusSummary=(extraWarnings=[])=>{
    const ignoredSides=new Set(getBatchIgnoredSides());
    const missingClubs=[];
    if(batchParsedSides.casa&&!homeCombo.hidden.value&&!ignoredSides.has('casa'))missingClubs.push(`Mandante ("${activeBatchItem.casaRaw||batchParsedSides.casa.clubName||'Casa'}")`);
    if(batchParsedSides.fora&&!awayCombo.hidden.value&&!ignoredSides.has('fora'))missingClubs.push(`Visitante ("${activeBatchItem.foraRaw||batchParsedSides.fora.clubName||'Fora'}")`);
    const ignoredNotes=[];
    if(ignoredSides.has('casa')){
      const nm=(homeCombo.hidden.value?name('clubes',homeCombo.hidden.value):(homeCombo.input.value.trim()||activeBatchItem.casaRaw||batchParsedSides.casa?.clubName||'Mandante'));
      ignoredNotes.push(homeCombo.hidden.value?`Mandante "${nm}" sem elenco cadastrado — escalação ignorada`:`Mandante "${nm}" não cadastrado — escalação ignorada`);
    }
    if(ignoredSides.has('fora')){
      const nm=(awayCombo.hidden.value?name('clubes',awayCombo.hidden.value):(awayCombo.input.value.trim()||activeBatchItem.foraRaw||batchParsedSides.fora?.clubName||'Visitante'));
      ignoredNotes.push(awayCombo.hidden.value?`Visitante "${nm}" sem elenco cadastrado — escalação ignorada`:`Visitante "${nm}" não cadastrado — escalação ignorada`);
    }
    const ignoredSuffix=ignoredNotes.length?` (${ignoredNotes.join('; ')}).`:'';
    const warnSuffix=extraWarnings.length?` Atenção: ${extraWarnings.join('; ')}.`:'';
    if(missingClubs.length){
      setLineupStatus(`Clube não identificado automaticamente: ${missingClubs.join(' e ')}. Selecione o clube acima para preencher a escalação automaticamente.${warnSuffix}`,true);
      return;
    }
    const filledCount=(ignoredSides.has('casa')?0:(lineup.casa.starters.filter(s=>s.jogador_id).length+lineup.casa.subs.filter(s=>s.jogador_id).length+(lineup.casa.coachId?1:0)))
      +(ignoredSides.has('fora')?0:(lineup.fora.starters.filter(s=>s.jogador_id).length+lineup.fora.subs.filter(s=>s.jogador_id).length+(lineup.fora.coachId?1:0)));
    const totalCount=(!ignoredSides.has('casa')&&batchParsedSides.casa?(batchParsedSides.casa.starters.length+batchParsedSides.casa.subs.length+(batchParsedSides.casa.coach?1:0)):0)
      +(!ignoredSides.has('fora')&&batchParsedSides.fora?(batchParsedSides.fora.starters.length+batchParsedSides.fora.subs.length+(batchParsedSides.fora.coach?1:0)):0);
    const scoreAutoNote=(()=>{
      const sc=activeBatchItem?.parsed?.score;
      if(!sc)return '';
      const gParts=[];
      const totalGoals=lineup.casa.goals.filter(g=>g.autor_id).length+lineup.fora.goals.filter(g=>g.autor_id).length;
      const totalOwn=(lineup.casa.ownGoals||0)+(lineup.fora.ownGoals||0);
      const totalAss=lineup.casa.goals.filter(g=>g.assistente_id).length+lineup.fora.goals.filter(g=>g.assistente_id).length;
      if(totalGoals)gParts.push(`${totalGoals} ${totalGoals===1?'gol':'gols'}`);
      if(totalOwn)gParts.push(`${totalOwn} ${totalOwn===1?'gol contra':'gols contra'}`);
      if(totalAss)gParts.push(`${totalAss} ${totalAss===1?'assistência':'assistências'}`);
      return ` Placar ${sc.casa}×${sc.fora}${gParts.length?` (${gParts.join(', ')})`:''}.`;
    })();
    if(unidentifiedLineupEntries.length){
      setLineupStatus(`Escalação carregada (${filledCount}/${totalCount} identificados).${scoreAutoNote} Resolva ${unidentifiedLineupEntries.length===1?'o registro não identificado':'os '+unidentifiedLineupEntries.length+' registros não identificados'} abaixo para liberar o salvamento.${ignoredSuffix}${warnSuffix}`,true);
    }else if(totalCount>0){
      setLineupStatus(`Escalação preenchida automaticamente: ${filledCount} de ${totalCount} identificados.${scoreAutoNote}${ignoredSuffix}${warnSuffix}`,Boolean(extraWarnings.length));
    }else if(ignoredNotes.length){
      setLineupStatus(`${ignoredNotes.join('; ')}.${scoreAutoNote}${warnSuffix}`,Boolean(extraWarnings.length));
    }
  };

  tryApplyBatchSide=side=>{
    if(!isBatchMode||!batchParsedSides[side]||batchAppliedSides[side])return;
    const clubId=side==='casa'?homeCombo.hidden.value:awayCombo.hidden.value;
    if(!clubId||!sideRequiresLineup(campCombo?.hidden.value,clubId)){
      batchAppliedSides[side]=true;
      updateBatchLineupStatusSummary();
      return;
    }
    const bucket=batchParsedSides[side];
    const singleSideParsed={
      sides:{
        casa:side==='casa'?bucket:{clubName:'',clubNames:[],formation:'',starters:[],subs:[],coach:null,goals:[],ownGoals:0},
        fora:side==='fora'?bucket:{clubName:'',clubNames:[],formation:'',starters:[],subs:[],coach:null,goals:[],ownGoals:0}
      },
      parsedCount:1,
      ignoredLines:[],
      overflowLines:[]
    };
    const integrity=validatePastedLineupIntegrity(singleSideParsed,{casa:'',fora:''});
    if(integrity.errors.length){
      setLineupStatus(`Escalação de ${side==='casa'?'Casa':'Fora'} bloqueada por inconsistência: ${integrity.errors.join(' ')}`,true);
      return;
    }
    const res=sideControllers[side].applyParsedSide(bucket,{hasScore:Boolean(activeBatchItem?.parsed?.score)});
    batchAppliedSides[side]=true;
    unidentifiedLineupEntries=[
      ...unidentifiedLineupEntries.filter(e=>e.side!==side),
      ...res.missing
    ];
    detectedShirtChanges=[
      ...detectedShirtChanges.filter(e=>e.side!==side),
      ...(res.shirtChanges||[])
    ];
    renderMissingLineupPanel();
    renderShirtChangesPanel();
    sideControllers[side]?.syncSubRows();
    linkedLineupEntries=[...linkedLineupEntries.filter(e=>e.side!==side),...res.linked];
    preview();
    updateBatchLineupStatusSummary(integrity.warnings);
  };

  if(isBatchMode){
    const initialIgnored=getBatchIgnoredSides();
    const batchIntegrity=validatePastedLineupIntegrity(activeBatchItem.parsed,{casa:'',fora:''},{ignoreSides:initialIgnored});
    if(batchIntegrity.errors.length){
      setLineupStatus(`Atenção na escalação colada: ${batchIntegrity.errors.join(' ')}`,true);
    }else{
      if(homeCombo.hidden.value&&sideRequiresLineup(campCombo?.hidden.value,homeCombo.hidden.value))tryApplyBatchSide('casa');
      if(awayCombo.hidden.value&&sideRequiresLineup(campCombo?.hidden.value,awayCombo.hidden.value))tryApplyBatchSide('fora');
      updateBatchLineupStatusSummary(batchIntegrity.warnings);
    }
    setTimeout(()=>{
      if(!f.isConnected)return;
      const gcInput=f.elements.namedItem('gols_casa');
      const gfInput=f.elements.namedItem('gols_fora');
      if(!campCombo.hidden.value)campCombo.input.focus();
      else if(!f.elements.namedItem('rodada').value.trim())f.elements.namedItem('rodada').focus();
      else if(!homeCombo.hidden.value&&!isSideIgnored('casa'))homeCombo.input.focus();
      else if(!awayCombo.hidden.value&&!isSideIgnored('fora'))awayCombo.input.focus();
      else if(activePastedStadiumRaw&&!stadium.hidden.value&&!isFreeStadiumAllowed())stadium.input.focus();
      else if(!gcInput.value.trim())gcInput.focus();
      else if(!gfInput.value.trim())gfInput.focus();
      else if(!posCasaInput.value.trim())posCasaInput.focus();
      else if(!posForaInput.value.trim())posForaInput.focus();
      else if(sideControllers.casa?.focusFirstPendingGoal())return;
      else if(sideControllers.fora?.focusFirstPendingGoal())return;
      else form.querySelector('button[type="submit"]')?.focus();
    },0);
  }else if(initialMode==='batch'){
    setTimeout(()=>{if(f.isConnected)lineupPasteEl.focus()},0);
  }

  const processLineupPaste=()=>{
    const raw=lineupPasteEl.value;
    if(!raw.trim()){
      setLineupStatus('Cole as linhas da escalação antes de processar.',true);
      lineupPasteEl.focus();
      return;
    }
    const multi=parseMultiGameLineupPaste(raw);
    if(!multi.games.length){
      setLineupStatus('Não foi possível identificar nenhuma linha válida de escalação. Verifique o formato colado.',true);
      lineupPasteEl.focus();
      return;
    }
    if(!edit&&!isBatchMode&&(multi.games.length>=2||(currentPasteMode==='batch'&&multi.games.length>=1))){
      const defaultCampId=campCombo.hidden.value||pins.campeonato_id||'';
      const defaultRodada=activeFutureGameId?(pins.rodada||''):(f.elements.namedItem('rodada').value.trim()||pins.rodada||'');
      const notes=[];
      if(multi.emptyHeaders)notes.push(`${multi.emptyHeaders} cabeçalho(s) sem escalação ignorado(s).`);
      if(multi.orphanLines.length)notes.push(`${multi.orphanLines.length} linha(s) antes do primeiro jogo ignorada(s).`);
      startLineupBatch(multi.games,{
        defaultCampId,
        defaultRodada,
        returnToTab:returnToTab||'realizados',
        extraNote:notes.join(' ')
      });
      return;
    }
    const singleGame=multi.games[0];
    if(singleGame.data){
      const dateInput=f.elements.namedItem('data');
      if(dateInput&&dateInput.value!==singleGame.data){
        dateInput.value=singleGame.data;
        refreshClubSelections();
      }
    }
    if(singleGame.rodadaRaw&&(!usePins||!pins.rodada)){
      const rodadaInput=f.elements.namedItem('rodada');
      const resolvedRound=matchPastedRoundToCamp(singleGame.rodadaRaw,campCombo.hidden.value,singleGame.data||f.elements.namedItem('data')?.value||'');
      if(rodadaInput&&resolvedRound&&!rodadaInput.value.trim()){
        rodadaInput.value=resolvedRound;
      }
    }
    if(singleGame.publico!=null){
      if(singleGame.publico>0&&closedGatesInput.checked){
        closedGatesInput.checked=false;
        publicInput.disabled=false;
      }
      if(!closedGatesInput.checked){
        publicInput.value=fmt(singleGame.publico);
        lastOpenPublicoValue=publicInput.value;
        publicInput.setCustomValidity('');
      }
    }
    const parsed=singleGame.parsed;
    const {sides,parsedCount}=parsed;
    if(!parsedCount){
      setLineupStatus('Não foi possível identificar nenhuma linha válida de escalação. Verifique o formato colado.',true);
      lineupPasteEl.focus();
      return;
    }
    const hasCasa=sides.casa.starters.length||sides.casa.subs.length||sides.casa.coach;
    const hasFora=sides.fora.starters.length||sides.fora.subs.length||sides.fora.coach;
    let campObjPaste=get('campeonatos',campCombo?.hidden.value);
    // Se o campeonato selecionado (ex.: Brasileiro) não contém um dos clubes colados,
    // tenta inferir automaticamente o campeonato compatível (ex.: Copa Libertadores para Mirassol x LDU).
    if(!activeEditId&&!activeFutureGameId&&(singleGame.casaRaw||sides.casa.clubName||singleGame.foraRaw||sides.fora.clubName)){
      const curChoices=campObjPaste?matchClubOptions(campObjPaste.id):options('clubes');
      const curHome=matchClubByPastedName(singleGame.casaRaw||sides.casa.clubName,curChoices,{camp:campObjPaste});
      const curAway=matchClubByPastedName(singleGame.foraRaw||sides.fora.clubName,curChoices.filter(c=>c.id!==curHome?.id),{camp:campObjPaste});
      if(!campObjPaste||!curHome||!curAway||(isPhaseLikeRoundRaw(singleGame.rodadaRaw)&&!campSupportsPhases(campObjPaste))){
        const allClubList=options('clubes');
        const altHome=curHome||matchClubByPastedName(singleGame.casaRaw||sides.casa.clubName,allClubList,{});
        const altAway=curAway||matchClubByPastedName(singleGame.foraRaw||sides.fora.clubName,allClubList.filter(c=>c.id!==altHome?.id),{});
        const mismatched=Boolean(campObjPaste&&((altHome&&!clubMatchesCampCountry(get('clubes',altHome.id),campObjPaste))||(altAway&&!clubMatchesCampCountry(get('clubes',altAway.id),campObjPaste))||(isPhaseLikeRoundRaw(singleGame.rodadaRaw)&&!campSupportsPhases(campObjPaste))));
        if(!campObjPaste||mismatched){
          const inferredId=inferCampForClubs(altHome?.id||'',altAway?.id||'',{rodadaRaw:singleGame.rodadaRaw});
          if(inferredId&&inferredId!==campCombo.hidden.value){
            const campOpt=options('campeonatos').find(o=>o.id===inferredId);
            if(campOpt){
              campCombo.choose(campOpt,false);
              refreshClubSelections();
              campObjPaste=get('campeonatos',inferredId);
            }
          }
        }
      }
    }
    const squadOnly=isCurrentCampSquadOnly();
    const isFlexibleCamp=currentCampAllowsUnregistered();
    if((hasCasa||singleGame.casaRaw)&&!homeCombo.hidden.value&&(singleGame.casaRaw||sides.casa.clubName)){
      const homeChoices=clubChoices(awayCombo.hidden.value);
      const matchedHome=matchClubByPastedName(singleGame.casaRaw||sides.casa.clubName,homeChoices,{camp:campObjPaste})||matchClubByPastedName(sides.casa.clubName,homeChoices,{camp:campObjPaste});
      if(matchedHome){
        homeCombo.choose(matchedHome,false);
        awayCombo.validateSelection();
        sideControllers.casa.setClub(matchedHome.id);
      }
    }
    if((hasFora||singleGame.foraRaw)&&!awayCombo.hidden.value&&(singleGame.foraRaw||sides.fora.clubName)){
      const awayChoices=clubChoices(homeCombo.hidden.value);
      const matchedAway=matchClubByPastedName(singleGame.foraRaw||sides.fora.clubName,awayChoices,{camp:campObjPaste})||matchClubByPastedName(sides.fora.clubName,awayChoices,{camp:campObjPaste});
      if(matchedAway){
        automaticAway=false;
        awayCombo.choose(matchedAway,false);
        homeCombo.validateSelection();
        sideControllers.fora.setClub(matchedAway.id);
      }
    }
    const ignoreSides=[];
    const ignoredClubNotes=[];
    if(squadOnly){
      if(!homeCombo.hidden.value){
        const rawHome=(homeCombo.input.value.trim()||singleGame.casaRaw||sides.casa.clubName||'').trim();
        if(rawHome)homeCombo.setFreeText(rawHome);
        sideControllers.casa.setClub('');
        ignoreSides.push('casa');
        if(rawHome)ignoredClubNotes.push(`Mandante "${rawHome}" não cadastrado — escalação e busca de estádio ignoradas`);
      }else if(!clubHasRegisteredSquad(homeCombo.hidden.value)){
        ignoreSides.push('casa');
        ignoredClubNotes.push(`Mandante "${name('clubes',homeCombo.hidden.value)}" sem elenco cadastrado — escalação ignorada`);
      }
      if(!awayCombo.hidden.value){
        const rawAway=(awayCombo.input.value.trim()||singleGame.foraRaw||sides.fora.clubName||'').trim();
        if(rawAway)awayCombo.setFreeText(rawAway);
        sideControllers.fora.setClub('');
        ignoreSides.push('fora');
        if(rawAway)ignoredClubNotes.push(`Visitante "${rawAway}" não cadastrado — escalação ignorada`);
      }else if(!clubHasRegisteredSquad(awayCombo.hidden.value)){
        ignoreSides.push('fora');
        ignoredClubNotes.push(`Visitante "${name('clubes',awayCombo.hidden.value)}" sem elenco cadastrado — escalação ignorada`);
      }
    }else if(isFlexibleCamp){
      const casaReg=Boolean(homeCombo.hidden.value);
      const foraReg=Boolean(awayCombo.hidden.value);
      if(!casaReg&&!foraReg){
        const casaHint=singleGame.casaRaw||sides.casa.clubName||'Casa';
        const foraHint=singleGame.foraRaw||sides.fora.clubName||'Fora';
        setLineupStatus(`Nenhum dos clubes (${casaHint} ou ${foraHint}) foi encontrado no cadastro. Selecione ao menos um clube cadastrado antes de processar a escalação.`,true);
        homeCombo.input.focus();
        return;
      }
      if((hasCasa||singleGame.casaRaw)&&!casaReg&&foraReg){
        const rawHome=(homeCombo.input.value.trim()||singleGame.casaRaw||sides.casa.clubName||'').trim();
        if(rawHome)homeCombo.setFreeText(rawHome);
        sideControllers.casa.setClub('');
        ignoreSides.push('casa');
        ignoredClubNotes.push(`Mandante "${rawHome||'Casa'}" não cadastrado — escalação ignorada`);
      }
      if((hasFora||singleGame.foraRaw)&&!foraReg&&casaReg){
        const rawAway=(awayCombo.input.value.trim()||singleGame.foraRaw||sides.fora.clubName||'').trim();
        if(rawAway)awayCombo.setFreeText(rawAway);
        sideControllers.fora.setClub('');
        ignoreSides.push('fora');
        ignoredClubNotes.push(`Visitante "${rawAway||'Fora'}" não cadastrado — escalação ignorada`);
      }
    }else{
      if(hasCasa&&!homeCombo.hidden.value){
        setLineupStatus(`Selecione o clube mandante (${singleGame.casaRaw||sides.casa.clubName||'Casa'}) antes de processar a escalação.`,true);
        homeCombo.input.focus();
        return;
      }
      if(hasFora&&!awayCombo.hidden.value){
        setLineupStatus(`Selecione o clube visitante (${singleGame.foraRaw||sides.fora.clubName||'Fora'}) antes de processar a escalação.`,true);
        awayCombo.input.focus();
        return;
      }
    }
    syncStadiumMode();
    if(singleGame.estadioRaw){
      activePastedStadiumRaw=singleGame.estadioRaw.trim();
      if(isUnregisteredHomeStadiumMode()){
        stadium.setFreeText(activePastedStadiumRaw);
      }else{
        const matchedStadium=matchStadiumByPastedName(activePastedStadiumRaw,options('estadios'),isBatchMode?activeBatch?.stadiumAliases:null);
        if(matchedStadium)stadium.choose(matchedStadium,false);
        else if(isFreeStadiumAllowed())stadium.setFreeText(activePastedStadiumRaw);
        else stadium.clear(false);
      }
      syncPastedStadiumHint();
    }else if(homeCombo.hidden.value&&!activePastedStadiumRaw){
      autoStadium(homeCombo.hidden.value);
    }
    if(singleGame.estadioRaw||singleGame.publico!=null)preview();
    const ignoredClubNote=ignoredClubNotes.join('; ');
    const integrity=validatePastedLineupIntegrity(parsed,{casa:homeCombo.hidden.value,fora:awayCombo.hidden.value},{ignoreSides,campId:campCombo?.hidden.value||''});
    if(integrity.errors.length){
      const errMsg=integrity.errors.join(' ');
      setLineupStatus(`Escalação bloqueada por inconsistência: ${errMsg}`,true);
      notify(`Escalação bloqueada: ${errMsg}`,true);
      return;
    }
    if(parsed.score){
      f.elements.namedItem('gols_casa').value=String(parsed.score.casa);
      f.elements.namedItem('gols_fora').value=String(parsed.score.fora);
    }
    let totalMatched=0, totalEntries=0;
    const nextMissing=[];
    const nextLinked=[];
    const nextShirtChanges=[];
    const sidesProcessed=[];
    if(hasCasa&&!ignoreSides.includes('casa')&&homeCombo.hidden.value){
      const res=sideControllers.casa.applyParsedSide(sides.casa,{hasScore:Boolean(parsed.score)});
      totalMatched+=res.matchedCount;
      totalEntries+=res.totalCount;
      nextMissing.push(...res.missing);
      nextLinked.push(...res.linked);
      nextShirtChanges.push(...(res.shirtChanges||[]));
      sidesProcessed.push('casa');
    }
    if(hasFora&&!ignoreSides.includes('fora')&&awayCombo.hidden.value){
      const res=sideControllers.fora.applyParsedSide(sides.fora,{hasScore:Boolean(parsed.score)});
      totalMatched+=res.matchedCount;
      totalEntries+=res.totalCount;
      nextMissing.push(...res.missing);
      nextLinked.push(...res.linked);
      nextShirtChanges.push(...(res.shirtChanges||[]));
      sidesProcessed.push('fora');
    }
    unidentifiedLineupEntries=[
      ...unidentifiedLineupEntries.filter(e=>!sidesProcessed.includes(e.side)&&!ignoreSides.includes(e.side)),
      ...nextMissing
    ];
    detectedShirtChanges=[
      ...detectedShirtChanges.filter(e=>!sidesProcessed.includes(e.side)&&!ignoreSides.includes(e.side)),
      ...nextShirtChanges
    ];
    renderMissingLineupPanel();
    renderShirtChangesPanel();
    sidesProcessed.forEach(s=>sideControllers[s]?.syncSubRows());
    linkedLineupEntries=[...linkedLineupEntries.filter(e=>!sidesProcessed.includes(e.side)&&!ignoreSides.includes(e.side)),...nextLinked];
    syncIgnoredPanels();
    preview();
    const ignoredSuffix=ignoredClubNote?` (${ignoredClubNote}).`:'';
    const warnSuffix=integrity.warnings.length?` Atenção: ${integrity.warnings.join('; ')}.`:'';
    const singleScoreNote=(()=>{
      if(!parsed.score)return '';
      const gParts=[];
      const totalGoals=lineup.casa.goals.filter(g=>g.autor_id).length+lineup.fora.goals.filter(g=>g.autor_id).length;
      const totalOwn=(lineup.casa.ownGoals||0)+(lineup.fora.ownGoals||0);
      const totalAss=lineup.casa.goals.filter(g=>g.assistente_id).length+lineup.fora.goals.filter(g=>g.assistente_id).length;
      if(totalGoals)gParts.push(`${totalGoals} ${totalGoals===1?'gol':'gols'}`);
      if(totalOwn)gParts.push(`${totalOwn} ${totalOwn===1?'gol contra':'gols contra'}`);
      if(totalAss)gParts.push(`${totalAss} ${totalAss===1?'assistência':'assistências'}`);
      return ` Placar ${parsed.score.casa}×${parsed.score.fora}${gParts.length?` (${gParts.join(', ')})`:''}.`;
    })();
    if(unidentifiedLineupEntries.length){
      setLineupStatus(`${totalMatched} de ${totalEntries} identificados.${singleScoreNote} Resolva ${unidentifiedLineupEntries.length===1?'o registro não identificado':'os '+unidentifiedLineupEntries.length+' registros não identificados'} abaixo para liberar o salvamento.${ignoredSuffix}${warnSuffix}`,true);
      notify(`Escalação parcialmente preenchida (${totalMatched}/${totalEntries}).${singleScoreNote} Resolva os registros não identificados para salvar.${ignoredSuffix}${warnSuffix}`,true);
    }else if(totalEntries>0){
      lineupPasteEl.value='';
      setLineupStatus(`Escalação preenchida automaticamente: ${totalMatched} de ${totalEntries} identificados.${singleScoreNote}${ignoredSuffix}${warnSuffix}`,Boolean(integrity.warnings.length));
      notify(`Escalação preenchida com sucesso (${totalMatched}/${totalEntries} identificados).${singleScoreNote}${ignoredSuffix}${warnSuffix}`,Boolean(integrity.warnings.length));
    }else if(ignoredClubNote){
      lineupPasteEl.value='';
      setLineupStatus(`${ignoredClubNote}.${singleScoreNote}${warnSuffix}`,Boolean(integrity.warnings.length));
      notify(`${ignoredClubNote}.${singleScoreNote}${warnSuffix}`,Boolean(integrity.warnings.length));
    }
  };
  lineupProcessBtn.onclick=processLineupPaste;
  lineupPasteEl.addEventListener('paste',()=>{setTimeout(()=>{if(lineupPasteEl.value.trim())lineupProcessBtn.focus()},0)});
  lineupPasteEl.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&lineupPasteEl.value.trim()){
      e.preventDefault();
      e.stopPropagation();
      processLineupPaste();
    }
  });
  const onGameSaveShortcut=e=>{
    if(!f.isConnected){window.removeEventListener('keydown',onGameSaveShortcut);return}
    if(!(e.ctrlKey||e.metaKey)||e.key!=='Enter')return;
    if(document.querySelector('dialog[open]'))return;
    if(e.target===lineupPasteEl&&lineupPasteEl.value.trim())return;
    e.preventDefault();
    if(document.activeElement&&f.contains(document.activeElement)&&document.activeElement.getAttribute?.('role')==='combobox'){
      document.activeElement.blur();
    }
    f.requestSubmit();
  };
  window.addEventListener('keydown',onGameSaveShortcut);

  const fail=msg=>{notify(msg,true);window.scrollTo({top:0,behavior:'smooth'})};
  f.onsubmit=async e=>{
    e.preventDefault();
    if(unidentifiedLineupEntries.length){
      const names=unidentifiedLineupEntries.map(it=>`${it.nome}${it.camisa?` (#${it.camisa})`:''}`).join(', ');
      lineupMissingEl.scrollIntoView({behavior:'smooth',block:'center'});
      return notify(`Não é possível salvar: cadastre primeiro ${unidentifiedLineupEntries.length===1?'o jogador não identificado':'os '+unidentifiedLineupEntries.length+' jogadores não identificados'}: ${names}.`,true);
    }
    const v=values();
    if(!v.data||!v.rodada?.trim())return fail('Informe a data e a rodada da partida.');
    if(!v.campeonato_id)return fail('Selecione o campeonato na lista.');
    const campObjForSubmit=get('campeonatos',v.campeonato_id);
    const isSquadOnlySubmit=campOnlySquadLineups(campObjForSubmit);
    const isFlexibleCampSubmit=campAllowsUnregisteredClub(campObjForSubmit);
    const casaId=v.casa_id||null, foraId=v.fora_id||null;
    const casaNomeUnreg=casaId?'':homeCombo.input.value.trim();
    const foraNomeUnreg=foraId?'':awayCombo.input.value.trim();
    const unregHomeSubmit=isSquadOnlySubmit&&!casaId;
    const allowFreeStadiumSubmit=isSquadOnlySubmit&&(!casaId||!clubHasRegisteredSquad(casaId));
    const estadioId=unregHomeSubmit?null:(v.estadio_id||null);
    const estadioNomeUnreg=(!estadioId&&allowFreeStadiumSubmit)?stadium.input.value.trim():'';
    if(!estadioId&&!allowFreeStadiumSubmit)return fail('Selecione o estádio na lista.');
    if(!isFlexibleCampSubmit){
      if(!casaId||!foraId)return fail('Selecione campeonato, mandante, visitante e estádio nas listas.');
    }else if(isSquadOnlySubmit){
      if(!casaId&&!casaNomeUnreg)return fail('Informe o nome do clube mandante ou selecione um clube cadastrado.');
      if(!foraId&&!foraNomeUnreg)return fail('Informe o nome do clube visitante ou selecione um clube cadastrado.');
    }else{
      if(!casaId&&!foraId)return fail('Selecione ao menos um clube cadastrado (mandante ou visitante).');
      if(!casaId&&!casaNomeUnreg)return fail('Informe o nome do clube mandante ou selecione um clube cadastrado.');
      if(!foraId&&!foraNomeUnreg)return fail('Informe o nome do clube visitante ou selecione um clube cadastrado.');
    }
    if(casaId&&foraId&&casaId===foraId)return fail('O mandante e o visitante precisam ser diferentes.');
    const casaLabelSubmit=casaId?name('clubes',casaId):casaNomeUnreg;
    const foraLabelSubmit=foraId?name('clubes',foraId):foraNomeUnreg;
    if(normalizePlayerKey(casaLabelSubmit)&&normalizePlayerKey(casaLabelSubmit)===normalizePlayerKey(foraLabelSubmit))return fail('O mandante e o visitante precisam ser diferentes.');
    if((casaId&&!matchClubOptions(v.campeonato_id,foraId||'').some(c=>c.id===casaId))||(foraId&&!matchClubOptions(v.campeonato_id,casaId||'').some(c=>c.id===foraId)))return fail('Os clubes cadastrados precisam ser compatíveis com o campeonato.');
    const blocked=roundClubIds(data.jogos,v.campeonato_id,v.rodada,v.data,activeEditId);
    if((casaId&&blocked.has(casaId))||(foraId&&blocked.has(foraId)))return fail('Um dos clubes já possui jogo cadastrado nesta rodada do campeonato.');
    const gameSeasonKey=canonicalSeasonKey(seasonOf(v.data,campObjForSubmit));
    const sameSide=(gId,gName,tId,tName)=>tId?gId===tId:(!gId&&normalizePlayerKey(gName)===normalizePlayerKey(tName));
    const dupSameDate=(data.jogos||[]).find(j=>j.id!==activeEditId&&j.campeonato_id===v.campeonato_id&&j.data===v.data&&sameSide(j.casa_id,j.casa_nome,casaId,casaNomeUnreg)&&sameSide(j.fora_id,j.fora_nome,foraId,foraNomeUnreg));
    if(dupSameDate)return fail(`Já existe uma partida cadastrada entre ${casaLabelSubmit} e ${foraLabelSubmit} em ${date(v.data)} no campeonato ${name('campeonatos',v.campeonato_id)} (Rodada ${dupSameDate.rodada}).`);
    if(campObjForSubmit?.formato!=='misto'){
      const dupInGames=(data.jogos||[]).find(j=>j.id!==activeEditId&&j.campeonato_id===v.campeonato_id&&canonicalSeasonKey(gameSeason(j))===gameSeasonKey&&sameSide(j.casa_id,j.casa_nome,casaId,casaNomeUnreg)&&sameSide(j.fora_id,j.fora_nome,foraId,foraNomeUnreg));
      if(dupInGames)return fail(`Já existe uma partida cadastrada entre ${casaLabelSubmit} (mandante) e ${foraLabelSubmit} (visitante) em ${name('campeonatos',v.campeonato_id)} na temporada ${gameSeasonKey} (Rodada ${dupInGames.rodada}). Repetição só é permitida em campeonatos mistos.`);
    }else{
      const rKeySubmit=roundKey(v.rodada);
      const dupSameRound=(data.jogos||[]).find(j=>j.id!==activeEditId&&j.campeonato_id===v.campeonato_id&&canonicalSeasonKey(gameSeason(j))===gameSeasonKey&&roundKey(j.rodada)===rKeySubmit&&sameSide(j.casa_id,j.casa_nome,casaId,casaNomeUnreg)&&sameSide(j.fora_id,j.fora_nome,foraId,foraNomeUnreg));
      if(dupSameRound)return fail(`Já existe uma partida cadastrada entre ${casaLabelSubmit} (mandante) e ${foraLabelSubmit} (visitante) em ${name('campeonatos',v.campeonato_id)} na temporada ${gameSeasonKey} (Rodada ${dupSameRound.rodada}).`);
    }
    if(v.gols_casa===''||v.gols_fora===''||!Number.isInteger(Number(v.gols_casa))||Number(v.gols_casa)<0||!Number.isInteger(Number(v.gols_fora))||Number(v.gols_fora)<0)return fail('Informe placares válidos (números inteiros maiores ou iguais a zero).');
    const closedGates=Boolean(v.portoes_fechados);
    const rawPublico=String(v.publico??'').trim();
    const hasPublico=!closedGates&&rawPublico!=='';
    if(hasPublico&&(!Number.isInteger(Number(rawPublico))||Number(rawPublico)<0||Number(rawPublico)>2147483647))return fail('Informe um público válido.');
    const publicoVal=closedGates?0:(hasPublico?Number(rawPublico):null);
    const cap=estadioId?capacity(v):null;
    if(estadioId&&!cap)return fail('Estádio sem capacidade válida.');

    const roundTrim=v.rodada.trim();
    const campFormatSubmit=normalizeCampFormat(campObjForSubmit?.formato);
    // Obrigatória só em campeonatos de pontos corridos a partir da 2ª rodada numérica; em Mata-mata, Misto, 1ª rodada, fases e clube não cadastrado é opcional.
    const positionRequired=campFormatSubmit==='pontos_corridos'&&/^(?:rodada\s*)?\d+[ªº°]?$/i.test(roundTrim)&&!isFirstRound(roundTrim);
    const rawPosCasa=String(v.posicao_casa??'').trim(), rawPosFora=String(v.posicao_fora??'').trim();
    const posCasa=rawPosCasa!==''?Number(rawPosCasa):null, posFora=rawPosFora!==''?Number(rawPosFora):null;
    const invalidPos=p=>p!==null&&(!Number.isInteger(p)||p<1);
    if(positionRequired&&((casaId&&posCasa===null)||(foraId&&posFora===null)))return fail('Informe a posição do mandante e a posição do visitante na tabela (obrigatório a partir da 2ª rodada).');
    if(invalidPos(posCasa)||invalidPos(posFora))return fail('Informe posições válidas (números inteiros a partir de 1).');
    const posConflicts=checkPositionConflictsUI();
    if(posConflicts.casaOverMax){
      posCasaInput.focus();
      return fail(`Não é possível salvar: a posição do mandante (${posCasa}º) não pode ser maior que o número de clubes do campeonato ${name('campeonatos',v.campeonato_id)} (${posConflicts.maxPos}).`);
    }
    if(posConflicts.foraOverMax){
      posForaInput.focus();
      return fail(`Não é possível salvar: a posição do visitante (${posFora}º) não pode ser maior que o número de clubes do campeonato ${name('campeonatos',v.campeonato_id)} (${posConflicts.maxPos}).`);
    }
    if(posConflicts.sameGame){
      posCasaInput.focus();
      return fail(`Não é possível salvar: mandante e visitante não podem estar na mesma posição (${posCasa}º).`);
    }
    if(posConflicts.entries.length){
      const firstSide=posConflicts.entries[0].side;
      (firstSide==='casa'?posCasaInput:posForaInput).focus();
      const details=posConflicts.entries.map(c=>`${c.pos}º já está cadastrada para ${c.otherClubId?name('clubes',c.otherClubId):gameClubName(c.otherGame,c.otherSide)} (${gameClubName(c.otherGame,'casa')} x ${gameClubName(c.otherGame,'fora')})`).join('; ');
      notifyWithLinks(
        `Não é possível salvar: posição duplicada na rodada ${roundTrim} (${name('campeonatos',v.campeonato_id)} · ${posConflicts.season}): ${details}.`,
        posConflicts.entries.filter(c=>!c.otherGame._pending).map(c=>({
          gameId:c.otherGame.id,
          focusField:c.otherSide==='casa'?'posicao_casa':'posicao_fora',
          label:`Editar ${gameClubName(c.otherGame,'casa')} x ${gameClubName(c.otherGame,'fora')} (${c.pos}º)`
        })),
        true
      );
      window.scrollTo({top:0,behavior:'smooth'});
      return;
    }

    const golsCasa=Number(v.gols_casa), golsFora=Number(v.gols_fora);
    const casaNeedsLineup=sideRequiresLineup(campObjForSubmit,casaId);
    const foraNeedsLineup=sideRequiresLineup(campObjForSubmit,foraId);
    const formacaoCasa=casaNeedsLineup?lineup.casa.formation.trim():null;
    const formacaoFora=foraNeedsLineup?lineup.fora.formation.trim():null;
    if(casaNeedsLineup&&!formacaoCasa)return fail('Informe a formação tática do time mandante.');
    if(foraNeedsLineup&&!formacaoFora)return fail('Informe a formação tática do time visitante.');

    const lineupRows=[], goalRows=[], assistRows=[], goalEventRows=[];
    for(const side of ['casa','fora']){
      const needsSide=side==='casa'?casaNeedsLineup:foraNeedsLineup;
      const clubId=side==='casa'?casaId:foraId;
      if(!needsSide||!clubId)continue;
      const label=side==='casa'?'Mandante':'Visitante';
      const expectedGoals=side==='casa'?golsCasa:golsFora;
      const st=lineup[side];
      const starters=st.starters.map(s=>s.jogador_id);
      if(starters.some(id=>!id))return fail(`${label}: informe obrigatoriamente todos os 11 jogadores titulares.`);
      const starterSet=new Set(starters);
      if(starterSet.size!==11)return fail(`${label}: não é permitido repetir jogadores entre os 11 titulares.`);
      const subs=st.subs.map(s=>s.jogador_id).filter(Boolean);
      const subSet=new Set(subs);
      if(subSet.size!==subs.length)return fail(`${label}: não é permitido repetir jogadores entre os reservas.`);
      if(subs.some(id=>starterSet.has(id)))return fail(`${label}: um jogador titular não pode aparecer também como reserva.`);
      const allTeamPlayerIds=[...starters,...subs];
      if(allTeamPlayerIds.some(id=>get('jogadores',id)?.clube_id!==clubId))return fail(`${label}: todos os jogadores escalados devem pertencer ao clube.`);
      if(allTeamPlayerIds.some(id=>get('jogadores',id)?.posicao==='Técnico'))return fail(`${label}: um técnico não pode ser escalado como titular ou reserva.`);
      if(st.coachId){
        const coach=get('jogadores',st.coachId);
        if(!coach||coach.clube_id!==clubId)return fail(`${label}: o técnico selecionado deve pertencer ao clube.`);
        if(coach.posicao!=='Técnico')return fail(`${label}: o técnico selecionado deve ter a posição Técnico.`);
      }

      const checkedSubs=st.starters.filter(s=>s.substituido).length+st.subs.filter(s=>s.jogador_id&&s.substituido).length;
      if(checkedSubs>MAX_SUBS||subs.length>MAX_SUBS){
        return fail(`${label}: são permitidas no máximo ${MAX_SUBS} substituições por time.`);
      }
      if(checkedSubs!==subs.length){
        return fail(`${label}: você marcou ${checkedSubs} jogador(es) substituído(s), mas informou ${subs.length} reserva(s). As quantidades devem ser iguais.`);
      }

      const ownGoals=Number(st.ownGoals);
      if(!Number.isInteger(ownGoals)||ownGoals<0)return fail(`${label}: informe um valor válido para gols contra.`);
      if(ownGoals>expectedGoals)return fail(`${label}: os gols contra (${ownGoals}) não podem exceder os gols do time (${expectedGoals}).`);

      const neededPlayerGoals=expectedGoals-ownGoals;
      const participantSet=new Set(allTeamPlayerIds);
      if(neededPlayerGoals===0){
        if(st.goals.some(g=>g.autor_id||g.assistente_id))return fail(`${label}: não deve haver autores de gol quando o saldo de gols de jogadores é 0.`);
      }else{
        if(st.goals.length!==neededPlayerGoals)return fail(`${label}: informe os autores dos ${neededPlayerGoals} gol(s).`);
        const goalsByPlayer=new Map();
        const assistsByPlayer=new Map();
        for(let i=0;i<st.goals.length;i++){
          const g=st.goals[i];
          if(!g.autor_id)return fail(`${label}: selecione o autor do gol na linha ${i+1}.`);
          if(!participantSet.has(g.autor_id))return fail(`${label}: apenas jogadores escalados na partida podem ser informados como autores de gol.`);
          if(g.assistente_id){
            if(!participantSet.has(g.assistente_id))return fail(`${label}: apenas jogadores escalados na partida podem ser informados como assistentes.`);
            if(g.assistente_id===g.autor_id)return fail(`${label}: o autor do gol ${i+1} não pode ser também o assistente do mesmo gol.`);
            assistsByPlayer.set(g.assistente_id,(assistsByPlayer.get(g.assistente_id)||0)+1);
          }
          goalsByPlayer.set(g.autor_id,(goalsByPlayer.get(g.autor_id)||0)+1);
          goalEventRows.push({clube_id:clubId,lado:side,autor_id:g.autor_id,assistente_id:g.assistente_id||null,ordem:i+1});
        }
        for(const [jogador_id,gols] of goalsByPlayer){
          goalRows.push({clube_id:clubId,jogador_id,lado:side,gols});
        }
        for(const [jogador_id,assistencias] of assistsByPlayer){
          assistRows.push({clube_id:clubId,jogador_id,lado:side,assistencias});
        }
      }

      const resolveSlotShirt=s=>{
        if(s.numero_camisa!=null&&s.numero_camisa!=='')return Number(s.numero_camisa);
        const pl=get('jogadores',s.jogador_id);
        return pl?.numero_camisa!=null?Number(pl.numero_camisa):null;
      };
      st.starters.forEach((s,idx)=>lineupRows.push({clube_id:clubId,jogador_id:s.jogador_id,lado:side,tipo:'titular',substituido:Boolean(s.substituido),ordem:idx+1,numero_camisa:resolveSlotShirt(s)}));
      st.subs.filter(s=>s.jogador_id).forEach((s,idx)=>lineupRows.push({clube_id:clubId,jogador_id:s.jogador_id,lado:side,tipo:'reserva',substituido:Boolean(s.substituido),ordem:idx+1,numero_camisa:resolveSlotShirt(s)}));
    }

    // Se um preenchimento automático foi trocado no campo, o vínculo passa a apontar para o novo jogador.
    for(const e of linkedLineupEntries){
      if((e.side==='casa'&&!casaNeedsLineup)||(e.side==='fora'&&!foraNeedsLineup))continue;
      if(findAssignedSlotLabel(e.side,e.playerId))continue;
      const st=lineup[e.side];
      const current=e.tipo==='tecnico'?st.coachId:(e.tipo==='titular'?st.starters:st.subs)[e.slotIndex]?.jogador_id;
      if(current){saveLineupLink(e,current);e.playerId=current}
    }

    const gamePayload={
      data:v.data,
      campeonato_id:v.campeonato_id,
      rodada:roundTrim,
      casa_id:casaId,
      fora_id:foraId,
      estadio_id:estadioId,
      gols_casa:golsCasa,
      gols_fora:golsFora,
      publico:publicoVal,
      capacidade:cap,
      posicao_casa:posCasa,
      posicao_fora:posFora,
      formacao_casa:formacaoCasa,
      formacao_fora:formacaoFora,
      gols_contra_casa:casaNeedsLineup?(Number(lineup.casa.ownGoals)||0):0,
      gols_contra_fora:foraNeedsLineup?(Number(lineup.fora.ownGoals)||0):0
    };
    const hasUnregisteredClubCols=data.jogos.some(j=>Object.prototype.hasOwnProperty.call(j,'casa_nome'))||!casaId||!foraId;
    if(hasUnregisteredClubCols){
      gamePayload.casa_nome=casaId?null:casaNomeUnreg;
      gamePayload.fora_nome=foraId?null:foraNomeUnreg;
    }
    const hasUnregisteredStadiumCol=data.jogos.some(j=>Object.prototype.hasOwnProperty.call(j,'estadio_nome'))||!estadioId||Boolean(estadioNomeUnreg);
    if(hasUnregisteredStadiumCol){
      gamePayload.estadio_nome=estadioId?null:(estadioNomeUnreg||null);
    }
    const hasCoachColumns=data.jogos.some(j=>Object.prototype.hasOwnProperty.call(j,'tecnico_casa_id'))||Boolean((casaNeedsLineup&&lineup.casa.coachId)||(foraNeedsLineup&&lineup.fora.coachId));
    if(hasCoachColumns){
      gamePayload.tecnico_casa_id=casaNeedsLineup?(lineup.casa.coachId||null):null;
      gamePayload.tecnico_fora_id=foraNeedsLineup?(lineup.fora.coachId||null):null;
    }
    const hasAdiadoColumn=data.jogos.some(j=>Object.prototype.hasOwnProperty.call(j,'adiado'))||Boolean(activeEditId&&get('jogos',activeEditId)?.adiado);
    if(hasAdiadoColumn)gamePayload.adiado=false;
    const hasClosedGatesCol=data.jogos.some(j=>Object.prototype.hasOwnProperty.call(j,'portoes_fechados'))||closedGates;
    if(hasClosedGatesCol)gamePayload.portoes_fechados=closedGates;
    const saveOpts={assistRows,goalEventRows,futureGameId:activeFutureGameId,returnToTab,batchItemId:isBatchMode?activeBatchItem.id:null,editIdOverride:activeEditId};
    if(!closedGates&&cap&&gamePayload.publico!=null&&gamePayload.publico>cap&&(activeEditId?get('jogos',activeEditId)?.ocupacao_manual:null)==null){
      $('#warning-text').textContent=`A ocupação calculada é ${pct(gamePayload.publico*100/cap)}. Deseja salvar mesmo assim?`;
      const dialog=$('#warning');
      $('#cancel-warning').onclick=()=>dialog.close();
      $('#confirm-warning').onclick=()=>{dialog.close();saveGameWithLineup(gamePayload,lineupRows,goalRows,saveOpts)};
      dialog.showModal();
    }else{
      await saveGameWithLineup(gamePayload,lineupRows,goalRows,saveOpts);
    }
  };
}
function pageWindow(total,requested,pageSize){const size=Math.max(1,Number(pageSize)||1),pages=Math.max(1,Math.ceil(total/size)),req=Number.isFinite(Number(requested))?Math.floor(Number(requested)):1,current=Math.min(pages,Math.max(1,req));return {pages,current,start:(current-1)*size,end:Math.min(total,current*size)}}
function gamePageWindow(total,requested){return pageWindow(total,requested,GAME_PAGE_SIZE)}
// Seleção vale somente para as linhas exibidas na página atual da lista.
function bindGameSelection(p,visible){
  const selectable=visible.filter(j=>!j._pending).map(j=>j.id);
  const allowed=new Set(selectable);
  for(const id of [...selectedGameIds])if(!allowed.has(id))selectedGameIds.delete(id);

  const headCells=p.querySelectorAll('thead th');
  headCells[0].classList.add('col-select');
  headCells[0].innerHTML='<label class="table-check" title="Selecionar os jogos exibidos"><input type="checkbox" data-select-all-games aria-label="Selecionar todos os jogos exibidos"></label>';
  p.querySelectorAll('tbody tr').forEach(tr=>tr.cells[0].classList.add('col-select'));
  const headChk=p.querySelector('[data-select-all-games]');
  const rowChks=[...p.querySelectorAll('[data-select-game]')];

  const bar=document.createElement('div');
  bar.className='bulk-bar';
  bar.setAttribute('role','region');
  bar.setAttribute('aria-label','Ações em massa para jogos');
  p.prepend(bar);

  const sync=()=>{
    const total=selectedGameIds.size;
    rowChks.forEach(c=>{
      c.checked=selectedGameIds.has(c.dataset.selectGame);
      c.closest('tr').classList.toggle('is-selected',c.checked);
    });
    headChk.disabled=!selectable.length;
    headChk.checked=selectable.length>0&&total===selectable.length;
    headChk.indeterminate=total>0&&total<selectable.length;
    bar.hidden=!total;
    if(!total){bar.innerHTML='';return}
    bar.innerHTML=`<div class="bulk-bar-info"><strong>${fmt(total)} ${total===1?'jogo selecionado':'jogos selecionados'}</strong></div><div class="bulk-bar-actions"><button type="button" class="secondary" data-clear-games>Limpar seleção</button><button type="button" class="danger" data-delete-games>Excluir selecionados</button></div>`;
    bar.querySelector('[data-clear-games]').onclick=()=>{selectedGameIds.clear();sync()};
    bar.querySelector('[data-delete-games]').onclick=()=>deleteSelectedGames();
  };
  headChk.onchange=()=>{
    selectedGameIds.clear();
    if(headChk.checked)selectable.forEach(id=>selectedGameIds.add(id));
    sync();
  };
  rowChks.forEach(c=>{c.onchange=()=>{
    if(c.checked)selectedGameIds.add(c.dataset.selectGame);
    else selectedGameIds.delete(c.dataset.selectGame);
    sync();
  }});
  sync();
}
function gamesCountLabel(n){return `${fmt(n)} ${n===1?'jogo':'jogos'}`}
function deleteSelectedGames(){
  const games=[...selectedGameIds].map(id=>get('jogos',id)).filter(j=>j&&!j._pending);
  if(!games.length)return;
  openGamesDeleteDialog({
    title:'Excluir jogos selecionados',
    description:'As escalações, gols e assistências desses jogos também serão excluídos. Essa ação não pode ser desfeita.',
    details:games.map(describe),
    targets:{jogos:games.map(j=>j.id)},
    onDone:()=>selectedGameIds.clear()
  });
}
// targets: {jogos:[ids], jogos_futuros:[ids]}. Com confirmWord, o botão só libera após digitar a palavra.
function openGamesDeleteDialog({title,description,details,targets,confirmWord='',onDone=()=>{}}){
  if(busy||document.querySelector('#delete-games-dialog'))return;
  const entries=Object.entries(targets).filter(([,ids])=>ids.length);
  const total=entries.reduce((sum,[,ids])=>sum+ids.length,0);
  if(!total)return;
  const dialog=document.createElement('dialog');
  dialog.id='delete-games-dialog';
  dialog.setAttribute('aria-labelledby','delete-games-dialog-title');
  dialog.innerHTML=`
    <div class="dialog-header">
      <div>
        <h2 id="delete-games-dialog-title">${esc(title)}</h2>
        <p>${esc(description)}</p>
      </div>
      <button type="button" class="secondary dialog-close" aria-label="Fechar">×</button>
    </div>
    <ul class="delete-games-list">${details.map(d=>`<li>${esc(d)}</li>`).join('')}</ul>
    ${confirmWord?`<label>Digite ${esc(confirmWord)} para confirmar<input type="text" data-confirm-word autocomplete="off"></label>`:''}
    <div class="dialog-message" role="alert" hidden></div>
    <div class="actions">
      <button type="button" class="danger" data-confirm ${confirmWord?'disabled':''}>Excluir ${gamesCountLabel(total)}</button>
      <button type="button" class="secondary" data-cancel>Cancelar</button>
    </div>
  `;
  document.body.append(dialog);
  const confirmBtn=dialog.querySelector('[data-confirm]');
  const cancelBtn=dialog.querySelector('[data-cancel]');
  const closeBtn=dialog.querySelector('.dialog-close');
  const wordInput=dialog.querySelector('[data-confirm-word]');
  const messageEl=dialog.querySelector('.dialog-message');
  let deleting=false, result=null;
  const message=text=>{messageEl.textContent=text;messageEl.hidden=!text;messageEl.classList.add('error')};
  const wordOk=()=>!wordInput||wordInput.value.trim().toUpperCase()===confirmWord;
  if(wordInput)wordInput.oninput=()=>{confirmBtn.disabled=!wordOk()};
  const cancel=()=>{if(!deleting)dialog.close()};
  closeBtn.onclick=cancel;
  cancelBtn.onclick=cancel;
  dialog.addEventListener('cancel',e=>{if(deleting)e.preventDefault()});
  dialog.addEventListener('close',()=>{
    dialog.remove();
    if(!result)return;
    onDone();
    render();
    notify(result.blocked
      ?`${gamesCountLabel(result.removed)} excluído(s). ${gamesCountLabel(result.blocked)} não puderam ser excluídos.`
      :`${gamesCountLabel(result.removed)} excluído(s).`,Boolean(result.blocked));
  },{once:true});
  confirmBtn.onclick=async()=>{
    if(deleting||!wordOk())return;
    deleting=true;
    busy=true;
    confirmBtn.disabled=true;
    confirmBtn.textContent='Excluindo…';
    cancelBtn.disabled=true;
    closeBtn.disabled=true;
    message('');
    let removed=0, blocked=0;
    try{
      for(const [t,ids] of entries){
        const {removedIds,blockedIds}=await deleteIdsInDb(t,ids);
        if(removedIds.length)applyLocalDelete(t,removedIds);
        removed+=removedIds.length;
        blocked+=blockedIds.length;
      }
      if(!removed){
        message('Nenhum jogo foi excluído. Verifique as permissões no banco de dados.');
        return;
      }
      result={removed,blocked};
      dialog.close();
    }catch(e){
      // A exclusão é feita em lotes: recarrega para mostrar o que realmente restou.
      try{await load();render()}catch{}
      message('A exclusão foi interrompida e parte dos jogos pode já ter sido excluída. '+(e.message||'Tente novamente.'));
    }finally{
      deleting=false;
      busy=false;
      if(!result){
        confirmBtn.disabled=!wordOk();
        confirmBtn.textContent=`Excluir ${gamesCountLabel(total)}`;
        cancelBtn.disabled=false;
        closeBtn.disabled=false;
      }
    }
  };
  dialog.showModal();
  cancelBtn.focus();
}

// Busca direto no banco (e não no cache do navegador) para não deixar jogos para trás.
async function fetchCampRows(t,columns,campId){
  const rows=[];
  while(true){
    const {data:r,error}=await db.from(t).select(columns).eq('campeonato_id',campId).order('id').range(rows.length,rows.length+999);
    if(error)throw error;
    if(!r?.length)return rows;
    rows.push(...r);
  }
}
async function findCampSeasonGames(campId,season){
  const campObj=get('campeonatos',campId);
  const [games,futures]=await Promise.all([
    fetchCampRows('jogos','id,data,adiado',campId),
    futureSchemaPending?[]:fetchCampRows('jogos_futuros','id,temporada,adiado',campId)
  ]);
  return {
    games:games.filter(j=>canonicalSeasonKey(seasonOf(j.data,campObj))===season),
    futures:futures.filter(j=>canonicalSeasonKey(j.temporada)===season)
  };
}
function campSeasonKeys(campId){
  const campObj=get('campeonatos',campId);
  const keys=new Set([
    ...data.jogos.filter(j=>j.campeonato_id===campId).map(j=>canonicalSeasonKey(seasonOf(j.data,campObj))),
    ...(data.jogos_futuros||[]).filter(j=>j.campeonato_id===campId).map(j=>canonicalSeasonKey(j.temporada))
  ]);
  return [...keys].filter(Boolean).sort().reverse();
}
function danger(){
  content.innerHTML='';
  const camps=data.campeonatos.map(c=>({id:c.id,label:c.pais?`${c.nome} (${c.pais})`:c.nome})).sort((a,b)=>a.label.localeCompare(b.label,'pt-BR'));
  if(!camps.some(c=>c.id===dangerFilter.camp))dangerFilter={camp:'',season:''};
  const seasons=dangerFilter.camp?campSeasonKeys(dangerFilter.camp):[];
  if(!seasons.includes(dangerFilter.season))dangerFilter.season='';

  const p=panel(`
    <h2>Excluir jogos de uma temporada</h2>
    <p>Apaga todos os jogos de um campeonato na temporada escolhida: realizados, adiados e futuros, com escalações, gols e assistências. Campeonato, clubes, estádios e jogadores são mantidos.</p>
    <div class="filters">
      ${combo('Campeonato','danger_camp',camps,dangerFilter.camp,true,'Digite para pesquisar')}
      <label>Temporada<select id="danger-season" ${seasons.length?'':'disabled'}><option value="">Selecione...</option>${seasons.map(v=>`<option value="${esc(v)}" ${v===dangerFilter.season?'selected':''}>${esc(v)}</option>`).join('')}</select></label>
    </div>
    <p class="danger-summary" role="status"></p>
    <div class="actions"><button type="button" class="danger" id="danger-delete" disabled>Excluir todos os jogos</button></div>
  `);
  p.classList.add('danger-zone');
  bindCombo(p,'danger_camp',camps,v=>{if(v===dangerFilter.camp)return;dangerFilter={camp:v,season:''};danger()},true);
  p.querySelector('#danger-season').onchange=e=>{dangerFilter.season=e.target.value;danger()};

  const summary=p.querySelector('.danger-summary');
  const button=p.querySelector('#danger-delete');
  const {camp,season}=dangerFilter;
  if(!camp){summary.textContent='Selecione o campeonato.';return}
  if(!seasons.length){summary.textContent='Este campeonato não tem jogos inseridos.';return}
  if(!season){summary.textContent='Selecione a temporada.';return}
  const campObj=get('campeonatos',camp);
  const filled=gamesWithLineupSet();
  const inSeason=data.jogos.filter(j=>j.campeonato_id===camp&&canonicalSeasonKey(seasonOf(j.data,campObj))===season);
  const futures=(data.jogos_futuros||[]).filter(j=>j.campeonato_id===camp&&canonicalSeasonKey(j.temporada)===season);
  const countLines=(games,futs)=>{
    const postponed=games.filter(j=>isGamePostponed(j,filled)).length+futs.filter(j=>j.adiado).length;
    const upcoming=futs.filter(j=>!j.adiado).length;
    const done=games.filter(j=>!isGamePostponed(j,filled)).length;
    return [`Realizados: ${fmt(done)}`,`Adiados: ${fmt(postponed)}`,`Futuros: ${fmt(upcoming)}`];
  };
  summary.textContent=countLines(inSeason,futures).join(' · ');
  button.disabled=false;
  button.onclick=async()=>{
    if(busy)return;
    button.disabled=true;
    button.textContent='Conferindo no banco…';
    try{
      const found=await findCampSeasonGames(camp,season);
      if(page!=='danger')return;
      if(!found.games.length&&!found.futures.length){
        await load();
        render();
        notify('Não há jogos para excluir nesta temporada.');
        return;
      }
      openGamesDeleteDialog({
        title:'Excluir todos os jogos da temporada',
        description:'Essa ação não pode ser desfeita.',
        details:[`${name('campeonatos',camp)} · Temporada ${season}`,...countLines(found.games,found.futures)],
        targets:{jogos:found.games.map(j=>j.id),jogos_futuros:found.futures.map(j=>j.id)},
        confirmWord:'EXCLUIR'
      });
    }catch(e){
      notify(e.message||'Não foi possível consultar os jogos.',true);
    }finally{
      button.disabled=false;
      button.textContent='Excluir todos os jogos';
    }
  };
}

function renderGameList(){
  const previous=content.querySelector('#game-list');
  const filled=gamesWithLineupSet();
  const all=filtered().sort((a,b)=>b.data.localeCompare(a.data)||a.id.localeCompare(b.id));
  const {pages,current,start,end}=gamePageWindow(all.length,gamePage);gamePage=current;
  const rows=all.slice(start,end).map(j=>{
    const hasLineup=filled.has(j.id);
    const adiadoCell=j._pending
      ?'—'
      :hasLineup
        ?`<label class="table-check" title="Jogos com escalação informada já foram realizados"><input type="checkbox" disabled></label>`
        :`<label class="table-check" title="Marcar jogo como adiado"><input type="checkbox" data-postpone-game="${esc(j.id)}"></label>`;
    const casaCell=j.casa_id?esc(name('clubes',j.casa_id)):`<span class="unreg-club" title="Clube não cadastrado">${esc(gameClubName(j,'casa'))}</span>`;
    const foraCell=j.fora_id?esc(name('clubes',j.fora_id)):`<span class="unreg-club" title="Clube não cadastrado">${esc(gameClubName(j,'fora'))}</span>`;
    const closedGates=isClosedGatesGame(j);
    const publicoCell=closedGates
      ?`${fmt(j.publico??0)} <span class="closed-gates-tag" title="Partida com portões fechados (não contabilizada na taxa de ocupação média)">Portões fechados</span>`
      :(j.publico==null?'—':fmt(j.publico));
    const ocupacaoCell=closedGates
      ?'<span class="muted-tag" title="Partida com portões fechados — não contabilizada na taxa de ocupação média">Portões fechados</span>'
      :j.ocupacao==null
        ?`<span>—</span>${j.ocupacao_manual!=null?' <small title="Valor editado manualmente">manual</small>':''}${j._pending?'':` <button type="button" class="secondary" data-occupancy="${esc(j.id)}" title="Editar taxa de ocupação" aria-label="Editar taxa de ocupação">✎</button>`}`
        :`<span class="${Number(j.ocupacao)>100?'warn':''}">${pct(j.ocupacao)}</span>${j.ocupacao_manual!=null?' <small title="Valor editado manualmente">manual</small>':''}${j._pending?'':` <button type="button" class="secondary" data-occupancy="${esc(j.id)}" title="Editar taxa de ocupação" aria-label="Editar taxa de ocupação">✎</button>`}`;
    const estadioCell=j.estadio_id
      ?esc(name('estadios',j.estadio_id))
      :(j.estadio_nome?`<span class="unreg-club" title="Estádio sem cadastro">${esc(gameStadiumName(j))}</span>`:'—');
    return [date(j.data),esc(name('campeonatos',j.campeonato_id)),esc(j.rodada),casaCell,fmt(j.gols_casa),fmt(j.gols_fora),foraCell,estadioCell,publicoCell,ocupacaoCell,esc(gameWinnerLabel(j)),adiadoCell,j._pending?'<span class="saving-pill">Salvando…</span>':actions(j)];
  });
  const visible=all.slice(start,end);
  const p=table(['','Data','Campeonato','Rodada','Casa','Gols casa','Gols fora','Fora','Estádio','Público','Tx. ocupação','Vencedor','Adiado','Ações'],rows.map((row,i)=>{
    const j=visible[i];
    const selectCell=j._pending?'':`<label class="table-check" title="Selecionar jogo"><input type="checkbox" data-select-game="${esc(j.id)}" aria-label="Selecionar ${esc(describe(j))}"></label>`;
    return [selectCell,...row];
  }));
  p.id='game-list';
  bindGameSelection(p,visible);
  if(previous)previous.replaceWith(p);
  bindActions(p,'jogos');
  p.querySelectorAll('[data-occupancy]').forEach(b=>b.onclick=()=>openOccupancyDialog(b.dataset.occupancy));
  p.querySelectorAll('[data-postpone-game]').forEach(cb=>cb.onchange=()=>toggleGamePostponed('jogos',cb.dataset.postponeGame,cb.checked));
  const nav=document.createElement('div');nav.className='pagination';nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Paginação de jogos');
  nav.innerHTML=`<span class="pagination-summary" role="status">Mostrando ${fmt(all.length?start+1:0)}–${fmt(end)} de ${fmt(all.length)} jogos</span><div class="pagination-controls"><button type="button" class="secondary" data-step="first" ${current===1?'disabled':''} aria-label="Primeira página">Primeira</button><button type="button" class="secondary" data-step="prev" ${current===1?'disabled':''}>Anterior</button><span class="page-indicator">Página ${fmt(current)} de ${fmt(pages)}</span><button type="button" class="secondary" data-step="next" ${current===pages?'disabled':''}>Próxima</button><button type="button" class="secondary" data-step="last" ${current===pages?'disabled':''} aria-label="Última página">Última</button></div>`;
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{gamePage=({first:1,prev:current-1,next:current+1,last:pages})[b.dataset.step];renderGameList()});p.append(nav);
}

function championshipTeamCount(campId,year=''){
  const seasonGames=data.jogos.filter(j=>j.campeonato_id===campId&&(!year||j.data.startsWith(year)));
  const campGames=seasonGames.length?seasonGames:data.jogos.filter(j=>j.campeonato_id===campId);
  const teams=new Set(campGames.flatMap(j=>[j.casa_id,j.fora_id]).filter(Boolean)).size;
  const maxPos=Math.max(0,...campGames.flatMap(j=>[Number(j.posicao_casa)||0,Number(j.posicao_fora)||0]));
  const size=Math.max(teams,maxPos);
  if(size>=5)return size;
  const camp=get('campeonatos',campId);
  const countryClubs=camp?data.clubes.filter(c=>normalizeText(c.pais)===normalizeText(camp.pais)).length:0;
  return countryClubs>=5?countryClubs:20;
}
function ageOnDate(birthDate,refDate){
  if(!birthDate||!refDate)return null;
  const [by,bm,bd]=String(birthDate).split('-').map(Number);
  const [ry,rm,rd]=String(refDate).split('-').map(Number);
  if(!by||!bm||!bd||!ry||!rm||!rd)return null;
  const bMs=Date.UTC(by,bm-1,bd), rMs=Date.UTC(ry,rm-1,rd);
  if(Number.isNaN(bMs)||Number.isNaN(rMs)||rMs<bMs)return null;
  return (rMs-bMs)/(365.2425*86400000);
}
function computeClubAgeStats(clubId,games){
  let allSum=0,allCount=0,allGames=0;
  let startSum=0,startCount=0,startGames=0;
  let subSum=0,subCount=0,subGames=0;
  const youngerArr=[], olderArr=[], equalArr=[];
  const byGame=group(data.jogo_jogadores,r=>r.jogo_id);
  for(const j of games){
    const rows=byGame.get(j.id)||[];
    const isHome=j.casa_id===clubId;
    const oppId=isHome?j.fora_id:j.casa_id;
    const clubRows=rows.filter(r=>r.clube_id===clubId);
    const oppRows=oppId?rows.filter(r=>r.clube_id===oppId):[];
    const clubAllAges=clubRows.map(r=>ageOnDate(get('jogadores',r.jogador_id)?.data_nascimento,j.data)).filter(a=>a!==null);
    const clubStartAges=clubRows.filter(r=>r.tipo==='titular').map(r=>ageOnDate(get('jogadores',r.jogador_id)?.data_nascimento,j.data)).filter(a=>a!==null);
    const clubSubAges=clubRows.filter(r=>r.tipo==='reserva').map(r=>ageOnDate(get('jogadores',r.jogador_id)?.data_nascimento,j.data)).filter(a=>a!==null);
    const oppAllAges=oppRows.map(r=>ageOnDate(get('jogadores',r.jogador_id)?.data_nascimento,j.data)).filter(a=>a!==null);

    if(clubAllAges.length){allGames++;allCount+=clubAllAges.length;allSum+=clubAllAges.reduce((s,a)=>s+a,0)}
    if(clubStartAges.length){startGames++;startCount+=clubStartAges.length;startSum+=clubStartAges.reduce((s,a)=>s+a,0)}
    if(clubSubAges.length){subGames++;subCount+=clubSubAges.length;subSum+=clubSubAges.reduce((s,a)=>s+a,0)}

    if(clubAllAges.length&&oppAllAges.length){
      const clubAvg=clubAllAges.reduce((s,a)=>s+a,0)/clubAllAges.length;
      const oppAvg=oppAllAges.reduce((s,a)=>s+a,0)/oppAllAges.length;
      const gf=isHome?Number(j.gols_casa):Number(j.gols_fora);
      const ga=isHome?Number(j.gols_fora):Number(j.gols_casa);
      const res=gf>ga?'v':gf===ga?'e':'d';
      if(clubAvg<oppAvg-1e-6)youngerArr.push({res});
      else if(clubAvg>oppAvg+1e-6)olderArr.push({res});
      else equalArr.push({res});
    }
  }
  return {
    participated:{avg:allCount?allSum/allCount:null,count:allCount,games:allGames},
    starters:{avg:startCount?startSum/startCount:null,count:startCount,games:startGames},
    subs:{avg:subCount?subSum/subCount:null,count:subCount,games:subGames},
    younger:recordBucket(youngerArr),
    older:recordBucket(olderArr),
    equal:recordBucket(equalArr)
  };
}
function recordBucket(arr){
  const jogos=arr.length;
  const v=arr.filter(x=>x.res==='v').length;
  const e=arr.filter(x=>x.res==='e').length;
  const d=arr.filter(x=>x.res==='d').length;
  return {jogos,v,e,d,winPct:jogos?v*100/jogos:null};
}
const CLUB_CARD_PAGE_SIZE=50;
const selectedGameIds=new Set();
// Fallback para campeonatos antigos sem formato_temporada salvo: países da lista seguem ano civil (latino); os demais, europeu (2026/2027).
const CALENDAR_YEAR_COUNTRIES=['brasil','argentina','estados unidos','japao','uruguai','chile','colombia','paraguai','noruega','suecia','china'];
function seasonOf(isoDate,campOrPais){
  const year=Number(String(isoDate||'').slice(0,4));
  if(!year)return '';
  const fmtMode=(campOrPais&&typeof campOrPais==='object')
    ?campSeasonFormat(campOrPais)
    :(CALENDAR_YEAR_COUNTRIES.includes(normalizeText(campOrPais))?'latino':'europeu');
  if(fmtMode==='latino')return String(year);
  const start=Number(String(isoDate).slice(5,7))>=7?year:year-1;
  return `${start}/${start+1}`;
}
function gameSeason(j){return seasonOf(j.data,get('campeonatos',j.campeonato_id))}
function todayIso(){return new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)}
function clubFilterBar(state,{campItems,games,currentSeasons,onChange}){
  const seasons=[...new Set([...games.map(gameSeason),...currentSeasons])].sort().reverse();
  const div=document.createElement('div');
  div.className='filters';
  div.innerHTML=combo('Campeonato','camp',campItems,state.camp,true)+`<label>Temporada<select id="season"><option value="current">Atual (${esc(currentSeasons.join(' · '))})</option><option value="" ${state.season===''?'selected':''}>Todas</option>${seasons.filter(y=>!currentSeasons.includes(y)).map(y=>`<option value="${y}" ${state.season===y?'selected':''}>${y}</option>`).join('')}</select></label>`;
  content.append(div);
  bindCombo(div,'camp',campItems,v=>{state.camp=v;onChange()},true);
  div.querySelector('#season').onchange=e=>{state.season=e.target.value;onChange()};
}
// season: 'current' = temporada de hoje (conforme o formato do campeonato), '' = todas.
function matchesClubFilter(j,state){
  if(state.camp&&j.campeonato_id!==state.camp)return false;
  if(!state.season)return true;
  if(state.season!=='current')return gameSeason(j)===state.season;
  return gameSeason(j)===seasonOf(todayIso(),get('campeonatos',j.campeonato_id));
}
function sectionHeading(text){const h=document.createElement('h2');h.textContent=text;h.style.margin='26px 0 12px';content.append(h);return h}
function clubes(){
  content.innerHTML='';
  if(clubStatsId&&get('clubes',clubStatsId))clubDetail();
  else{clubStatsId='';clubCards()}
}
function clubCards(){
  const camps=clubList.camp?[get('campeonatos',clubList.camp)]:data.campeonatos;
  const currentSeasons=[...new Set(camps.filter(Boolean).map(c=>seasonOf(todayIso(),c)))];
  const activeGames=realizedGames();
  const campItems=options('campeonatos');
  const countryItems=uniqueLabeledOptions((data.clubes||[]).map(c=>c.pais));
  const resolvedSeasons=currentSeasons.length?currentSeasons:[seasonOf(todayIso())];
  const seasons=[...new Set([...activeGames.map(gameSeason),...resolvedSeasons])].sort().reverse();

  const filterBar=document.createElement('div');
  filterBar.className='filters';
  filterBar.innerHTML=`
    ${liveFilterCombo('País','club_country',clubList.country,'Todos · digite para filtrar')}
    ${combo('Campeonato','camp',campItems,clubList.camp,true)}
    <label>Temporada<select id="season"><option value="current">Atual (${esc(resolvedSeasons.join(' · '))})</option><option value="" ${clubList.season===''?'selected':''}>Todas</option>${seasons.filter(y=>!resolvedSeasons.includes(y)).map(y=>`<option value="${y}" ${clubList.season===y?'selected':''}>${y}</option>`).join('')}</select></label>
    <button type="button" class="secondary" id="club-clear-filters">Limpar filtros</button>
  `;
  content.append(filterBar);

  const host=document.createElement('div');
  host.id='club-cards-host';
  content.append(host);

  let baseItems=data.clubes.slice();
  if(clubList.camp||clubList.season){
    const ids=new Set(activeGames.filter(j=>matchesClubFilter(j,clubList)).flatMap(j=>[j.casa_id,j.fora_id]).filter(Boolean));
    baseItems=baseItems.filter(c=>ids.has(c.id));
  }
  baseItems.sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));

  const renderClubGrid=()=>{
    host.innerHTML='';
    const countryQ=normalizeText(clubList.country);
    const items=countryQ?baseItems.filter(c=>normalizeText(c.pais).includes(countryQ)):baseItems;
    const {pages,current,start,end}=pageWindow(items.length,clubCardPage,CLUB_CARD_PAGE_SIZE);
    clubCardPage=current;
    if(!items.length){
      const emptyPanel=document.createElement('div');
      emptyPanel.className='panel';
      emptyPanel.innerHTML='<div class="empty">Nenhum clube encontrado neste filtro.</div>';
      host.append(emptyPanel);
      return;
    }
    const grid=document.createElement('div');
    grid.className='club-grid';
    grid.innerHTML=items.slice(start,end).map(c=>`<button type="button" class="club-card" data-club="${esc(c.id)}">${img(c)||'<span class="club-card-blank" aria-hidden="true">⚽</span>'}<span>${esc(c.nome)}</span></button>`).join('');
    host.append(grid);
    grid.querySelectorAll('[data-club]').forEach(b=>b.onclick=()=>{clubStatsId=b.dataset.club;clubView={camp:'',season:'current'};render();window.scrollTo({top:0})});
    const nav=document.createElement('div');nav.className='pagination';nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Paginação de clubes');
    nav.innerHTML=`<span class="pagination-summary" role="status">Mostrando ${fmt(start+1)}–${fmt(end)} de ${fmt(items.length)} clubes</span><div class="pagination-controls"><button type="button" class="secondary" data-step="-1" ${current===1?'disabled':''}>Anterior</button><span class="page-indicator">Página ${fmt(current)} de ${fmt(pages)}</span><button type="button" class="secondary" data-step="1" ${current===pages?'disabled':''}>Próxima</button></div>`;
    nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{clubCardPage=current+Number(b.dataset.step);renderClubGrid();window.scrollTo({top:0})});
    host.append(nav);
  };

  bindLiveFilterCombo(filterBar,'club_country',countryItems,{allLabel:'Todos',onInput:v=>{clubList.country=v;clubCardPage=1;renderClubGrid()}});
  bindCombo(filterBar,'camp',campItems,v=>{clubList.camp=v;clubCardPage=1;render()},true);
  filterBar.querySelector('#season').onchange=e=>{clubList.season=e.target.value;clubCardPage=1;render()};
  filterBar.querySelector('#club-clear-filters').onclick=()=>{clubList={camp:'',season:'current',country:''};clubCardPage=1;render()};
  renderClubGrid();
}
function clubTotals(clubId,games){
  const t={jogos:games.length,v:0,e:0,d:0,gf:0,ga:0,cs:0,cg:0,publico:0,mandos:0,attMandos:0};
  for(const j of games){
    const home=j.casa_id===clubId,gf=Number(home?j.gols_casa:j.gols_fora),ga=Number(home?j.gols_fora:j.gols_casa);
    t.gf+=gf;t.ga+=ga;t.cs+=Number(ga===0);t.cg+=Number(gf===0);
    if(gf>ga)t.v++;else if(gf===ga)t.e++;else t.d++;
    if(home){
      t.mandos++;
      if(j.publico!=null&&Number.isFinite(Number(j.publico))){t.attMandos++;t.publico+=Number(j.publico)}
    }
  }
  t.aprov=t.jogos?(3*t.v+t.e)*100/(3*t.jogos):null;
  t.winPct=t.jogos?t.v*100/t.jogos:null;
  t.media=t.attMandos?t.publico/t.attMandos:null;
  return t;
}
function clubDetail(){
  const clubId=clubStatsId,clubObj=get('clubes',clubId);
  const everyGame=realizedGames().filter(j=>j.casa_id===clubId||j.fora_id===clubId);
  const toolbar=document.createElement('div');
  toolbar.className='page-toolbar';
  toolbar.innerHTML=`<h2 class="club-title">${img(clubObj)}${esc(clubObj.nome)}</h2><button type="button" class="secondary">← Voltar para clubes</button>`;
  toolbar.querySelector('button').onclick=()=>{clubStatsId='';render()};
  content.append(toolbar);
  const playedCamps=new Set(everyGame.map(j=>j.campeonato_id));
  const detailCamps=clubView.camp?[get('campeonatos',clubView.camp)].filter(Boolean):[...playedCamps].map(id=>get('campeonatos',id)).filter(Boolean);
  const detailCurrentSeasons=[...new Set(detailCamps.map(c=>seasonOf(todayIso(),c)))];
  clubFilterBar(clubView,{campItems:options('campeonatos',c=>playedCamps.has(c.id)),games:everyGame,currentSeasons:detailCurrentSeasons.length?detailCurrentSeasons:[seasonOf(todayIso(),clubObj.pais)],onChange:()=>render()});
  const games=everyGame.filter(j=>matchesClubFilter(j,clubView));

  const total=clubTotals(clubId,games),orDash=(v,f)=>v===null?'—':f(v);
  metrics([['Jogos',fmt(total.jogos)],['Vitórias',fmt(total.v)],['Empates',fmt(total.e)],['Derrotas',fmt(total.d)],['Gols marcados',fmt(total.gf)],['Gols sofridos',fmt(total.ga)],['Aproveitamento',orDash(total.aprov,pct)],['% de vitórias',orDash(total.winPct,pct)]]);
  content.lastElementChild.classList.add('metrics-4');

  const cells=(label,t)=>[label,fmt(t.jogos),fmt(t.v),fmt(t.e),fmt(t.d),fmt(t.gf),fmt(t.ga),fmt(t.gf-t.ga),orDash(t.aprov,pct),orDash(t.media,fmt),fmt(t.publico),fmt(t.cs),fmt(t.cg)];
  const campRows=[...group(games,j=>j.campeonato_id)].sort(([a],[b])=>name('campeonatos',a).localeCompare(name('campeonatos',b),'pt-BR')).map(([id,arr])=>cells(esc(name('campeonatos',id)),clubTotals(clubId,arr)));
  sectionHeading('Total por campeonato');
  table(['Campeonato','Jogos','Vitórias','Empates','Derrotas','Gols marcados','Gols sofridos','Saldo','Aproveitamento','Média de público','Público total','Clean sheets','Clean goals'],games.length?[...campRows,cells('<strong>Total geral</strong>',total).map((c,i)=>i?`<strong>${c}</strong>`:c)]:[]);

  const entries=games
    .filter(j=>Number.isInteger(j.posicao_casa)&&j.posicao_casa>=1&&Number.isInteger(j.posicao_fora)&&j.posicao_fora>=1)
    .map(j=>{
      const isHome=j.casa_id===clubId;
      const clubPos=isHome?j.posicao_casa:j.posicao_fora;
      const oppPos=isHome?j.posicao_fora:j.posicao_casa;
      const gf=isHome?Number(j.gols_casa):Number(j.gols_fora);
      const ga=isHome?Number(j.gols_fora):Number(j.gols_casa);
      const res=gf>ga?'v':gf===ga?'e':'d';
      const campSize=championshipTeamCount(j.campeonato_id,j.data.slice(0,4));
      return {game:j,clubPos,oppPos,res,campSize,bottom5Start:Math.max(1,campSize-4)};
    });

  const baseHeading=sectionHeading('Desempenho por faixa da tabela');
  baseHeading.insertAdjacentHTML('afterend',`<p>${fmt(entries.length)} de ${fmt(games.length)} jogos do filtro têm posição informada.</p>`);
  const above=recordBucket(entries.filter(x=>x.oppPos<x.clubPos));
  const below=recordBucket(entries.filter(x=>x.oppPos>x.clubPos));
  const top5=recordBucket(entries.filter(x=>x.oppPos<=5));
  const bottom5=recordBucket(entries.filter(x=>x.oppPos>=x.bottom5Start));
  const sizes=[...new Set(entries.map(x=>x.campSize))];
  const bottom5Range=sizes.length===1?`${Math.max(1,sizes[0]-4)}º ao ${sizes[0]}º`:'5 últimos de cada campeonato';

  const cardSub=(b,extra='')=>b.jogos?`${fmt(b.v)}V · ${fmt(b.e)}E · ${fmt(b.d)}D (${fmt(b.jogos)} ${b.jogos===1?'jogo':'jogos'})${extra?' · '+extra:''}`:(extra||'Sem jogos');
  metrics([
    ['% vitórias vs acima',above.winPct===null?'—':pct(above.winPct),{sub:cardSub(above)}],
    ['% vitórias vs abaixo',below.winPct===null?'—':pct(below.winPct),{sub:cardSub(below)}],
    ['% vitórias vs 5 primeiros',top5.winPct===null?'—':pct(top5.winPct),{sub:cardSub(top5,'1º ao 5º')}],
    ['% vitórias vs 5 últimos',bottom5.winPct===null?'—':pct(bottom5.winPct),{sub:cardSub(bottom5,bottom5Range)}]
  ]);

  const summaryRows=[
    ['Adversários acima na tabela',above],
    ['Adversários abaixo na tabela',below],
    ['Entre os 5 primeiros (1º ao 5º)',top5],
    [`Entre os 5 últimos (${bottom5Range})`,bottom5]
  ].map(([label,b])=>[esc(label),fmt(b.jogos),fmt(b.v),fmt(b.e),fmt(b.d),b.winPct===null?'—':pct(b.winPct)]);
  const summaryPanel=panel(`<h2>Resumo por faixa na tabela</h2><div class="scroll"><table><thead><tr><th>Cenário</th><th>Jogos</th><th>Vitórias</th><th>Empates</th><th>Derrotas</th><th>% Vitórias</th></tr></thead><tbody>${summaryRows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
  summaryPanel.id='club-range-summary';

  roundPositionCharts(clubId,games);

  const byPos=[...group(entries,x=>x.oppPos)].map(([pos,arr])=>{
    const b=recordBucket(arr);
    return {
      values:{pos,jogos:b.jogos,v:b.v,e:b.e,d:b.d,winPct:b.winPct??-1},
      cells:[`${pos}º lugar`,fmt(b.jogos),fmt(b.v),fmt(b.e),fmt(b.d),pct(b.winPct)]
    };
  });
  const posCols=[
    {key:'pos',label:'Posição do adversário',type:'number',defaultDir:'asc'},
    {key:'jogos',label:'Jogos',type:'number',defaultDir:'desc'},
    {key:'v',label:'Vitórias',type:'number',defaultDir:'desc'},
    {key:'e',label:'Empates',type:'number',defaultDir:'desc'},
    {key:'d',label:'Derrotas',type:'number',defaultDir:'desc'},
    {key:'winPct',label:'% Vitórias',type:'number',defaultDir:'desc'}
  ];
  sectionHeading('Desempenho contra cada posição da tabela');
  const renderPosTable=()=>{
    const prev=content.querySelector('#club-pos-table');
    const {panel:tp}=sortableTable({
      id:'club-pos-table',
      columns:posCols,
      rows:byPos,
      sort:clubPosSort,
      onSort:next=>{clubPosSort=next;renderPosTable()}
    });
    if(prev)prev.replaceWith(tp);
  };
  renderPosTable();

  const ageStats=computeClubAgeStats(clubId,games);
  const ageHeading=document.createElement('h2');
  ageHeading.textContent='Idade do elenco nas partidas';
  ageHeading.style.margin='26px 0 12px';
  content.append(ageHeading);

  const fmtAge=v=>v===null?'—':`${fmt(v,2)} anos`;
  const ageSub=(s,unit)=>s.games?`${fmt(s.games)} ${s.games===1?'jogo':'jogos'} · ${fmt(s.count)} ${unit}`:'Sem escalações cadastradas';
  metrics([
    ['Média de idade (participaram)',fmtAge(ageStats.participated.avg),{sub:ageSub(ageStats.participated,'participações')}],
    ['Média de idade (titulares)',fmtAge(ageStats.starters.avg),{sub:ageSub(ageStats.starters,'titulares')}],
    ['Média de idade (reservas)',fmtAge(ageStats.subs.avg),{sub:ageSub(ageStats.subs,'entradas')}],
    ['% vitórias (time mais jovem)',ageStats.younger.winPct===null?'—':pct(ageStats.younger.winPct),{sub:cardSub(ageStats.younger)}],
    ['% vitórias (time mais velho)',ageStats.older.winPct===null?'—':pct(ageStats.older.winPct),{sub:cardSub(ageStats.older)}]
  ]);

  const ageCompRows=[
    ['Time mais jovem que o adversário',ageStats.younger],
    ['Time mais velho que o adversário',ageStats.older],
    ...(ageStats.equal.jogos?[['Mesma média de idade do adversário',ageStats.equal]]:[])
  ].map(([label,b])=>[esc(label),fmt(b.jogos),fmt(b.v),fmt(b.e),fmt(b.d),b.winPct===null?'—':pct(b.winPct)]);
  const agePanel=panel(`<h2>Vitórias por comparação de idade contra o adversário</h2><div class="scroll"><table><thead><tr><th>Cenário</th><th>Jogos</th><th>Vitórias</th><th>Empates</th><th>Derrotas</th><th>% Vitórias</th></tr></thead><tbody>${ageCompRows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
  agePanel.id='club-age-summary';

  const split=document.createElement('div');split.className='club-split';
  const left=document.createElement('div'),right=document.createElement('div');
  left.className='club-split-table';right.className='club-split-stadium';
  const mark=content.children.length;
  clubScorersTable(clubId,games);
  left.append(...[...content.children].slice(mark));
  clubStadiumSection(clubId,games,total);
  right.append(...[...content.children].slice(mark));
  split.append(left,right);content.append(split);
}
function clubStadiumSection(clubId,games,total){
  const homeGames=games.filter(j=>j.casa_id===clubId);
  const occupancy=homeGames.length?stats(homeGames).ocup:null;
  sectionHeading('Público como mandante');
  metrics([['Jogos em casa',fmt(total.mandos)],['Média de público',total.media===null?'—':fmt(total.media)],['Público total',fmt(total.publico)],['Taxa de ocupação média',occupancy===null?'—':pct(occupancy)]]);
  // Estádio mais usado como mandante no filtro; sem jogos, o cadastrado para o clube.
  const mostUsed=[...group(homeGames,j=>j.estadio_id)].sort((a,b)=>b[1].length-a[1].length)[0]?.[0];
  const stadium=get('estadios',mostUsed)||data.estadios.find(e=>stadiumClubIds(e).includes(clubId));
  if(!stadium){panel('<div class="empty">Nenhum estádio cadastrado para este clube.</div>');return}
  const share=Math.min(1,Math.max(0,(occupancy??0)/100));
  const p=panel(`<div class="stadium-head">${lazyImg(stadium,'estadios')}<div><h2>${esc(stadium.nome)}</h2><p>Capacidade: ${fmt(stadium.capacidade)}</p></div></div><div class="seat-legend"><span class="taken">Ocupado${occupancy===null?'':` (${pct(occupancy)})`}</span><span class="free">Livre</span></div><h3>Vista de cima</h3>${stadiumTopView(share)}<h3>Vista de dentro do campo</h3>${stadiumInsideView(share)}<p class="stadium-note">${occupancy===null?(homeGames.length?'Sem jogos com entrada de torcedores neste filtro.':'Sem jogos em casa neste filtro.'):'Ilustração de um estádio padrão: a proporção de cadeiras verdes representa a ocupação média, não os lugares reais.'}</p>`);
  p.id='club-stadium';
  ensureImagesLoaded('estadios',[stadium.id]);
}
// Sorteio fixo por cadeira, para o desenho não mudar a cada abertura.
function seatOrder(count,share){
  const order=Array.from({length:count},(_,i)=>[Math.imul(i+1,2654435761)>>>0,i]).sort((a,b)=>a[0]-b[0]);
  return new Set(order.slice(0,Math.round(count*share)).map(x=>x[1]));
}
// Fileiras de cadeiras ao redor de um campo de 105 x 68 (metros), com cantos arredondados.
function stadiumSeats(rows,rowGap,seatGap){
  const seats=[];
  for(let row=0;row<rows;row++){
    const off=7+row*rowGap,r=9+off,hx=52.5+off-r,hz=34+off-r;
    const straight=(x0,z0,x1,z1)=>{const len=Math.hypot(x1-x0,z1-z0),n=Math.floor(len/seatGap);for(let i=0;i<n;i++){if(i%14===13)continue;const t=(i+.5)/n;seats.push({x:x0+(x1-x0)*t,z:z0+(z1-z0)*t,row})}};
    const corner=(cx,cz,from)=>{const n=Math.floor(r*Math.PI/2/seatGap);for(let i=0;i<n;i++){const a=from+(i+.5)/n*Math.PI/2;seats.push({x:cx+r*Math.cos(a),z:cz+r*Math.sin(a),row})}};
    straight(-hx,-hz-r,hx,-hz-r);corner(hx,-hz,-Math.PI/2);
    straight(hx+r,-hz,hx+r,hz);corner(hx,hz,0);
    straight(hx,hz+r,-hx,hz+r);corner(-hx,hz,Math.PI/2);
    straight(-hx-r,hz,-hx-r,-hz);corner(-hx,-hz,Math.PI);
  }
  return seats;
}
const PITCH_LINES=(()=>{
  const rect=(x0,z0,x1,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1],[x0,z0]];
  const circle=Array.from({length:41},(_,i)=>[9.15*Math.cos(i/40*2*Math.PI),9.15*Math.sin(i/40*2*Math.PI)]);
  return [rect(-52.5,-34,52.5,34),[[0,-34],[0,34]],circle,rect(-52.5,-20.15,-36,20.15),rect(36,-20.15,52.5,20.15),rect(-52.5,-9.15,-47,9.15),rect(47,-9.15,52.5,9.15)];
})();
function stadiumTopView(share){
  const seats=stadiumSeats(11,2.1,1.9),taken=seatOrder(seats.length,share);
  const paths=['',''];
  seats.forEach((s,i)=>paths[taken.has(i)?1:0]+=`M${(s.x-.65).toFixed(1)} ${(s.z-.65).toFixed(1)}h1.3v1.3h-1.3z`);
  const W=2*(52.5+31),H=2*(34+31);
  return `<svg class="stadium-art" viewBox="${-W/2} ${-H/2} ${W} ${H}" role="img" aria-label="Estádio visto de cima"><rect x="${-W/2+1}" y="${-H/2+1}" width="${W-2}" height="${H-2}" rx="39" class="stand"/><rect x="-58.5" y="-40" width="117" height="80" rx="14" class="apron"/><rect x="-52.5" y="-34" width="105" height="68" class="grass"/>${PITCH_LINES.map(l=>`<polyline class="line" points="${l.map(p=>p.join(',')).join(' ')}"/>`).join('')}<path class="seat-free" d="${paths[0]}"/><path class="seat-taken" d="${paths[1]}"/></svg>`;
}
// Projeção em perspectiva: câmera dentro do campo, olhando para o gol do fundo.
function stadiumInsideView(share){
  const W=1000,H=500,F=470,eye={x:-22,y:11,z:0},horizon=205,near=1;
  const cam=(x,y,z)=>({d:x-eye.x,s:z-eye.z,h:y-eye.y});
  const screen=c=>[W/2+F*c.s/c.d,horizon-F*c.h/c.d];
  // Recorta o polígono no plano próximo para nada "atrás" da câmera distorcer o desenho.
  const poly=(points,cls)=>{
    const pts=points.map(p=>cam(...p)),out=[];
    pts.forEach((a,i)=>{const b=pts[(i+1)%pts.length];if(a.d>=near)out.push(a);if((a.d>=near)!==(b.d>=near)){const t=(near-a.d)/(b.d-a.d);out.push({d:near,s:a.s+(b.s-a.s)*t,h:a.h+(b.h-a.h)*t})}});
    return out.length>2?`<polygon class="${cls}" points="${out.map(c=>screen(c).map(v=>v.toFixed(1)).join(',')).join(' ')}"/>`:'';
  };
  const rows=18,rowGap=1.4,rise=1.3,height=row=>1.5+row*rise;
  const ring=off=>{const r=9+off,hx=52.5+off-r,hz=34+off-r,pts=[];for(const [cx,cz,from] of [[hx,-hz,-Math.PI/2],[hx,hz,0],[-hx,hz,Math.PI/2],[-hx,-hz,Math.PI]])for(let i=0;i<=10;i++){const a=from+i/10*Math.PI/2;pts.push([cx+r*Math.cos(a),cz+r*Math.sin(a)])}pts.push(pts[0]);return pts};
  const inner=ring(6),outer=ring(7+rows*rowGap),top=height(rows);
  let bowl='';
  for(let i=0;i<inner.length-1;i++){
    const [a,b,c,d]=[inner[i],inner[i+1],outer[i+1],outer[i]];
    bowl+=poly([[a[0],0,a[1]],[b[0],0,b[1]],[b[0],1.2,b[1]],[a[0],1.2,a[1]]],'wall')+poly([[a[0],1.2,a[1]],[b[0],1.2,b[1]],[c[0],top,c[1]],[d[0],top,d[1]]],'stand')+poly([[d[0],top,d[1]],[c[0],top,c[1]],[c[0],top+3,c[1]],[d[0],top+3,d[1]]],'wall');
  }
  let pitch=poly([[-58,0,-40],[58,0,-40],[58,0,40],[-58,0,40]],'apron');
  for(let i=0;i<10;i++)pitch+=poly([[-52.5+i*10.5,0,-34],[-42+i*10.5,0,-34],[-42+i*10.5,0,34],[-52.5+i*10.5,0,34]],i%2?'grass':'grass-alt');
  for(const line of PITCH_LINES)for(let i=0;i<line.length-1;i++){
    let a=cam(line[i][0],0,line[i][1]),b=cam(line[i+1][0],0,line[i+1][1]);
    if(a.d<near&&b.d<near)continue;
    const clip=(p,q)=>{const t=(near-p.d)/(q.d-p.d);return {d:near,s:p.s+(q.s-p.s)*t,h:p.h+(q.h-p.h)*t}};
    if(a.d<near)a=clip(a,b);else if(b.d<near)b=clip(b,a);
    const [x1,y1]=screen(a),[x2,y2]=screen(b);
    pitch+=`<line class="line" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  }
  const goal=[[52.5,0,-3.66],[52.5,2.44,-3.66],[52.5,2.44,3.66],[52.5,0,3.66]].map(p=>screen(cam(...p)).map(v=>v.toFixed(1)).join(',')).join(' ');
  const seats=stadiumSeats(rows,rowGap,1.25),taken=seatOrder(seats.length,share),paths=['',''];
  seats.forEach((s,i)=>{
    const c=cam(s.x,height(s.row)+.6,s.z);
    if(c.d<6)return;
    const [x,y]=screen(c),size=Math.min(11,F*.85/c.d);
    if(x<-10||x>W+10)return;
    paths[taken.has(i)?1:0]+=`M${(x-size/2).toFixed(1)} ${(y-size/2).toFixed(1)}h${size.toFixed(1)}v${size.toFixed(1)}h${(-size).toFixed(1)}z`;
  });
  return `<svg class="stadium-art inside" viewBox="0 0 ${W} ${H}" role="img" aria-label="Estádio visto de dentro do campo"><rect width="${W}" height="${H}" class="sky"/>${bowl}${pitch}<path class="seat-free" d="${paths[0]}"/><path class="seat-taken" d="${paths[1]}"/><polyline class="goal" points="${goal}"/></svg>`;
}
// Posição informada na rodada N = posição no início de N; a da rodada N+1 = posição no fim de N.
function roundPositions(clubId,games){
  const known=new Map();let last=0;
  for(const j of games){
    const round=Number(String(j.rodada).match(/\d+/)?.[0]);
    if(!round)continue;
    last=Math.max(last,round);
    const pos=j.casa_id===clubId?j.posicao_casa:j.posicao_fora;
    if(Number.isInteger(pos)&&pos>=1)known.set(round,pos);
  }
  if(!known.size)return [];
  return Array.from({length:last},(_,i)=>({round:i+1,start:known.get(i+1)??null,end:known.get(i+2)??null}));
}
function roundPositionCharts(clubId,games){
  sectionHeading('Posição na tabela por rodada');
  const groups=[...group(games,j=>j.campeonato_id+'|'+gameSeason(j))].map(([key,arr])=>{const [camp,season]=key.split('|');return {camp,season,points:roundPositions(clubId,arr),size:championshipTeamCount(camp,arr[0].data.slice(0,4))}}).filter(g=>g.points.length);
  if(!groups.length){panel('<div class="empty">Nenhum jogo deste filtro tem a posição na tabela informada.</div>');return}
  for(const g of groups){
    const W=Math.max(1100,g.points.length*40+80),H=240,left=40,top=14,bottom=34;
    const x=i=>left+(g.points.length===1?(W-left-24)/2:i*(W-left-24)/(g.points.length-1));
    const y=pos=>top+(pos-1)*(H-top-bottom)/Math.max(1,g.size-1);
    let svg=`<svg class="chart pos-chart" viewBox="0 0 ${W} ${H}" style="max-width:${W}px" role="img" aria-label="Posição por rodada">`;
    for(const pos of [...new Set([1,Math.round(g.size/4),Math.round(g.size/2),Math.round(g.size*3/4),g.size])].filter(p=>p>=1))svg+=`<line x1="${left}" y1="${y(pos)}" x2="${W-24}" y2="${y(pos)}"/><text x="${left-8}" y="${y(pos)+4}" text-anchor="end">${pos}º</text>`;
    for(const [key,label,cls] of [['start','Início da rodada','pos-start'],['end','Fim da rodada','pos-end']]){
      let segment=[];
      const flush=()=>{if(segment.length>1)svg+=`<polyline class="${cls}" points="${segment.join(' ')}"/>`;segment=[]};
      g.points.forEach((p,i)=>{
        if(p[key]===null){flush();return}
        segment.push(`${x(i)},${y(p[key])}`);
        svg+=`<circle class="${cls}" cx="${x(i)}" cy="${y(p[key])}" r="${key==='start'?4:2.5}"><title>Rodada ${p.round} · ${label}: ${p[key]}º</title></circle>`;
      });
      flush();
    }
    g.points.forEach((p,i)=>svg+=`<text x="${x(i)}" y="${H-10}" text-anchor="middle">R${p.round}</text>`);
    const rows=g.points.map(p=>`<td>${p.start===null?'—':p.start+'º'}</td>`).join(''),ends=g.points.map(p=>`<td>${p.end===null?'—':p.end+'º'}</td>`).join('');
    panel(`<h2>${esc(name('campeonatos',g.camp))} · ${esc(g.season)}</h2><div class="pos-legend"><span class="pos-start">Início da rodada</span><span class="pos-end">Fim da rodada</span></div><div class="scroll chart-wrap">${svg}</svg></div><div class="scroll"><table><thead><tr><th>Rodada</th>${g.points.map(p=>`<th>${p.round}</th>`).join('')}</tr></thead><tbody><tr><td>Início</td>${rows}</tr><tr><td>Fim</td>${ends}</tr></tbody></table></div>`);
  }
}
function clubScorersTable(clubId,games){
  const gameIds=new Set(games.map(j=>j.id)),goals=new Map(),assists=new Map();
  for(const g of data.jogo_gols)if(g.clube_id===clubId&&gameIds.has(g.jogo_id))goals.set(g.jogador_id,(goals.get(g.jogador_id)||0)+Number(g.gols));
  for(const a of data.jogo_assistencias||[])if(a.clube_id===clubId&&gameIds.has(a.jogo_id))assists.set(a.jogador_id,(assists.get(a.jogador_id)||0)+Number(a.assistencias));
  const played=new Map();
  for(const r of data.jogo_jogadores)if(r.clube_id===clubId&&gameIds.has(r.jogo_id)){if(!played.has(r.jogador_id))played.set(r.jogador_id,new Set());played.get(r.jogador_id).add(r.jogo_id)}
  // Elenco atual + quem atuou, marcou ou deu assistência pelo clube no filtro.
  const ids=new Set([...data.jogadores.filter(p=>p.clube_id===clubId).map(p=>p.id),...data.jogo_jogadores.filter(r=>r.clube_id===clubId&&gameIds.has(r.jogo_id)).map(r=>r.jogador_id),...goals.keys(),...assists.keys()]);
  const rows=[...ids].map(id=>get('jogadores',id)).filter(p=>p&&p.posicao!=='Técnico').map(p=>{
    const gols=goals.get(p.id)||0,assistencias=assists.get(p.id)||0,jogos=played.get(p.id)?.size||0;
    return {values:{camisa:p.numero_camisa,nome:p.nome_popular,posicao:p.posicao,jogos,gols,assistencias},cells:[p.numero_camisa??'—',`<span class="player-cell">${img(p)||`<span class="player-blank" data-lazy-player-cell="${esc(p.id)}" aria-hidden="true"></span>`}${esc(p.nome_popular)}</span>`,esc(p.posicao||'—'),fmt(jogos),fmt(gols),fmt(assistencias)]};
  });
  const columns=[['camisa','Camisa','number'],['nome','Jogador','string'],['posicao','Posição','string'],['jogos','Jogos','number'],['gols','Gols','number'],['assistencias','Assistências','number']].map(([key,label,type])=>({key,label,type,defaultDir:key==='gols'||key==='jogos'||key==='assistencias'?'desc':'asc',className:key==='nome'||key==='posicao'?'col-left':''}));
  sectionHeading('Jogadores, gols e assistências');
  const renderScorers=()=>{
    const prev=content.querySelector('#club-scorers');
    const {panel:tp}=sortableTable({id:'club-scorers',columns,rows,sort:scorerSort,onSort:next=>{scorerSort=next;renderScorers()}});
    if(prev)prev.replaceWith(tp);
    ensureImagesLoaded('jogadores',[...ids]);
  };
  renderScorers();
}
function computeH2HStats(clubIds,games){
  const set=new Set(clubIds);
  const m=new Map(clubIds.map(id=>[id,{p:0,gf:0,ga:0,awayGf:0,v:0,j:0}]));
  for(const j of games){
    if(!j.casa_id||!j.fora_id||!set.has(j.casa_id)||!set.has(j.fora_id))continue;
    const hc=m.get(j.casa_id), ac=m.get(j.fora_id);
    const gc=Number(j.gols_casa)||0, gf=Number(j.gols_fora)||0;
    hc.j++;ac.j++;
    hc.gf+=gc;hc.ga+=gf;
    ac.gf+=gf;ac.ga+=gc;ac.awayGf+=gf;
    if(gc>gf){hc.p+=3;hc.v++}
    else if(gf>gc){ac.p+=3;ac.v++}
    else{hc.p++;ac.p++}
  }
  return m;
}
function resolveTiebreakerGroup(group,rules,games,rIdx=0){
  if(group.length<=1)return group.slice();
  if(rIdx>=rules.length){
    return group.slice().sort((a,b)=>name('clubes',a.id).localeCompare(name('clubes',b.id),'pt-BR'));
  }
  const rule=rules[rIdx];
  if(!rule||!rule.supported)return resolveTiebreakerGroup(group,rules,games,rIdx+1);
  if(rule.kind.startsWith('h2h')&&rule.twoClubsOnly&&group.length!==2){
    return resolveTiebreakerGroup(group,rules,games,rIdx+1);
  }
  let h2h=null;
  if(rule.kind.startsWith('h2h')){
    h2h=computeH2HStats(group.map(s=>s.id),games);
    let hasAnyGame=false;
    for(const st of h2h.values())if(st.j>0){hasAnyGame=true;break}
    if(!hasAnyGame)return resolveTiebreakerGroup(group,rules,games,rIdx+1);
  }
  const keyTuple=s=>{
    switch(rule.kind){
      case 'vitorias':return [s.v];
      case 'vitorias_fora':return [s.awayV];
      case 'saldo_gols':return [s.gf-s.ga];
      case 'gols_marcados':return [s.gf];
      case 'gols_fora':return [s.awayGf];
      case 'gols_sofridos':return [-s.ga];
      case 'menos_derrotas':return [-s.d];
      case 'clean_sheets':return [s.cs];
      case 'h2h_pontos':{const h=h2h.get(s.id);return [h.p]}
      case 'h2h_saldo':{const h=h2h.get(s.id);return [h.gf-h.ga]}
      case 'h2h_gols_marcados':{const h=h2h.get(s.id);return [h.gf]}
      case 'h2h_gols_fora':{const h=h2h.get(s.id);return [h.awayGf]}
      case 'h2h':{const h=h2h.get(s.id);return [h.p,h.gf-h.ga,h.gf,h.awayGf]}
      default:return [0];
    }
  };
  const compareTuples=(ta,tb)=>{
    for(let i=0;i<ta.length;i++){
      if(ta[i]!==tb[i])return tb[i]-ta[i];
    }
    return 0;
  };
  const decorated=group.map(s=>({s,t:keyTuple(s)})).sort((a,b)=>compareTuples(a.t,b.t));
  const out=[];
  let i=0;
  while(i<decorated.length){
    let j=i+1;
    while(j<decorated.length&&compareTuples(decorated[i].t,decorated[j].t)===0)j++;
    const bucket=decorated.slice(i,j).map(x=>x.s);
    if(bucket.length===1){
      out.push(bucket[0]);
    }else if(rule.kind.startsWith('h2h')&&bucket.length<group.length){
      out.push(...resolveTiebreakerGroup(bucket,rules,games,rIdx));
    }else{
      out.push(...resolveTiebreakerGroup(bucket,rules,games,rIdx+1));
    }
    i=j;
  }
  return out;
}
function computeChampionshipStandings(games,campObj,{extraClubIds=[]}={}){
  const m=new Map();
  const ensure=id=>{
    if(!id)return null;
    let s=m.get(id);
    if(!s){
      s={id,j:0,p:0,v:0,e:0,d:0,gf:0,ga:0,cs:0,cg:0,awayV:0,awayGf:0};
      m.set(id,s);
    }
    return s;
  };
  for(const cid of extraClubIds)ensure(cid);
  for(const j of games){
    const gc=Number(j.gols_casa)||0, gf=Number(j.gols_fora)||0;
    const hc=ensure(j.casa_id);
    if(hc){
      hc.j++;hc.gf+=gc;hc.ga+=gf;hc.cs+=Number(gf===0);hc.cg+=Number(gc===0);
      if(gc>gf){hc.v++;hc.p+=3}else if(gc===gf){hc.e++;hc.p++}else hc.d++;
    }
    const ac=ensure(j.fora_id);
    if(ac){
      ac.j++;ac.gf+=gf;ac.ga+=gc;ac.awayGf+=gf;ac.cs+=Number(gc===0);ac.cg+=Number(gf===0);
      if(gf>gc){ac.v++;ac.p+=3;ac.awayV++}else if(gf===gc){ac.e++;ac.p++}else ac.d++;
    }
  }
  const customRules=normalizeCampTiebreakers(campObj);
  const rules=customRules.length?customRules:[
    {ordem:1,criterio:'Maior número de vitórias',kind:'vitorias',twoClubsOnly:false,supported:true},
    {ordem:2,criterio:'Maior saldo de gols',kind:'saldo_gols',twoClubsOnly:false,supported:true},
    {ordem:3,criterio:'Maior número de gols marcados',kind:'gols_marcados',twoClubsOnly:false,supported:true}
  ];
  const byPoints=[...m.values()].sort((a,b)=>b.p-a.p);
  const ranked=[];
  let i=0;
  while(i<byPoints.length){
    let j=i+1;
    while(j<byPoints.length&&byPoints[j].p===byPoints[i].p)j++;
    const tied=byPoints.slice(i,j);
    ranked.push(...resolveTiebreakerGroup(tied,rules,games,0));
    i=j;
  }
  return {rows:ranked,rules,hasCustomRules:customRules.length>0};
}
function championshipSeasonsList(campId){
  const seasons=new Set();
  for(const j of realizedGames()){
    if(j.campeonato_id===campId)seasons.add(canonicalSeasonKey(gameSeason(j)));
  }
  for(const jf of data.jogos_futuros||[]){
    if(jf.campeonato_id===campId)seasons.add(canonicalSeasonKey(jf.temporada));
  }
  return [...seasons].filter(Boolean).sort((a,b)=>(seasonStartYear(b)||0)-(seasonStartYear(a)||0)||b.localeCompare(a,'pt-BR'));
}
function defaultStandingsSeason(campId,seasons){
  if(!seasons.length)return '';
  const realizedBySeason=new Set(realizedGames().filter(j=>j.campeonato_id===campId).map(j=>canonicalSeasonKey(gameSeason(j))));
  const latestRealized=seasons.find(s=>realizedBySeason.has(s));
  return latestRealized||seasons[0];
}
function formatPlayerClubsCell(player,clubIdSet){
  const ids=[...clubIdSet].filter(Boolean);
  if(!ids.length&&player?.clube_id)ids.push(player.clube_id);
  ids.sort((a,b)=>(b===player?.clube_id?1:0)-(a===player?.clube_id?1:0)||name('clubes',a).localeCompare(name('clubes',b),'pt-BR'));
  return ids.map(cid=>{
    const c=get('clubes',cid);
    const label=esc(c?.nome||'—');
    const isCurrent=Boolean(player?.clube_id&&cid===player.clube_id);
    return `<span class="leader-club-item">${img(c)}${isCurrent?`<strong>${label}</strong>`:label}</span>`;
  }).join('<span class="leader-club-sep"> / </span>');
}
function openCampPlayerGamesDialog(entry,mode,campObj,seasonLabel){
  document.querySelector('#camp-player-games-dialog')?.remove();
  const dialog=document.createElement('dialog');
  dialog.id='camp-player-games-dialog';
  dialog.className='camp-player-dialog';
  const p=entry.player;
  const showCampCol=!campObj;
  const titleSuffix=mode==='artilharia'?'Jogos com gol':mode==='assistencias'?'Jogos com assistência':'Jogos com participação em gol';
  const matchRows=entry.matches.slice().sort((a,b)=>b.game.data.localeCompare(a.game.data)||b.game.id.localeCompare(a.game.id));
  const summaryParts=[`${fmt(entry.jogos)} ${entry.jogos===1?'jogo':'jogos'}`];
  if(mode==='artilharia'||mode==='participacoes')summaryParts.push(`${fmt(entry.gols)} ${entry.gols===1?'gol':'gols'}`);
  if(mode==='assistencias'||mode==='participacoes')summaryParts.push(`${fmt(entry.assistencias)} ${entry.assistencias===1?'assistência':'assistências'}`);
  if(mode==='participacoes')summaryParts.push(`${fmt(entry.participacoes)} ${entry.participacoes===1?'participação':'participações'}`);
  const campTh=showCampCol?'<th class="col-left">Campeonato</th>':'';
  const headerCols=mode==='artilharia'
    ? `<th>Data</th>${campTh}<th>Rodada</th><th class="col-left">Partida</th><th class="col-left">Clube</th><th>Gols</th>`
    : mode==='assistencias'
      ? `<th>Data</th>${campTh}<th>Rodada</th><th class="col-left">Partida</th><th class="col-left">Clube</th><th>Assistências</th>`
      : `<th>Data</th>${campTh}<th>Rodada</th><th class="col-left">Partida</th><th class="col-left">Clube</th><th>Gols</th><th>Assistências</th><th>Total</th>`;
  const bodyHtml=matchRows.map(m=>{
    const g=m.game;
    const matchText=`${esc(gameClubName(g,'casa'))} <strong>${fmt(g.gols_casa)} x ${fmt(g.gols_fora)}</strong> ${esc(gameClubName(g,'fora'))}`;
    const clubObj=get('clubes',m.clube_id);
    const clubCell=`<span class="leader-club-item">${img(clubObj)}${esc(clubObj?.nome||'—')}</span>`;
    const campTd=showCampCol?`<td class="col-left">${esc(name('campeonatos',g.campeonato_id))}</td>`:'';
    const statCellsHtml=mode==='artilharia'
      ? `<td><strong>${fmt(m.gols)}</strong></td>`
      : mode==='assistencias'
        ? `<td><strong>${fmt(m.assistencias)}</strong></td>`
        : `<td>${fmt(m.gols)}</td><td>${fmt(m.assistencias)}</td><td><strong>${fmt(m.gols+m.assistencias)}</strong></td>`;
    return `<tr><td>${esc(date(g.data))}</td>${campTd}<td>${esc(g.rodada)}</td><td class="col-left">${matchText}</td><td class="col-left">${clubCell}</td>${statCellsHtml}</tr>`;
  }).join('');
  dialog.innerHTML=`
    <div class="dialog-header">
      <div class="camp-player-dialog-head">
        <span class="camp-player-dialog-photo">${playerAvatarMarkup(p)}</span>
        <div>
          <h2>${esc(p.nome_popular)}</h2>
          <p>${esc(p.posicao||'—')}${campObj?` · ${esc(campObj.nome)}`:''}${seasonLabel?` · ${esc(seasonLabel)}`:''} · ${esc(titleSuffix)}</p>
          <p class="camp-player-dialog-summary">${esc(summaryParts.join(' · '))}</p>
        </div>
      </div>
      <button type="button" class="secondary dialog-close" aria-label="Fechar">×</button>
    </div>
    <div class="scroll camp-player-dialog-table">
      <table>
        <thead><tr>${headerCols}</tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
    <div class="actions"><button type="button" class="secondary" data-close-dialog>Fechar</button></div>
  `;
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove());
  dialog.querySelector('.dialog-close').onclick=()=>dialog.close();
  dialog.querySelector('[data-close-dialog]').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.showModal();
}
function campeonato(){
  content.innerHTML='';
  if(campViewId&&get('campeonatos',campViewId))campDetail();
  else{campViewId='';campCards()}
}
function campCards(){
  const allItems=(data.campeonatos||[]).slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  if(!allItems.length){panel('<div class="empty">Nenhum campeonato cadastrado ainda.</div>');return}
  const countryItems=uniqueLabeledOptions(allItems.map(c=>c.pais));
  const filterBar=document.createElement('div');
  filterBar.className='filters camp-cards-filters';
  filterBar.innerHTML=`
    ${liveFilterCombo('País','camp_country',campListFilter.country,'Todos · digite para filtrar')}
    <button type="button" class="secondary" id="camp-clear-filters">Limpar filtros</button>
  `;
  content.append(filterBar);

  const host=document.createElement('div');
  host.id='camp-cards-host';
  content.append(host);

  const renderCampGrid=()=>{
    host.innerHTML='';
    const countryQ=normalizeText(campListFilter.country);
    const items=countryQ?allItems.filter(c=>normalizeText(c.pais).includes(countryQ)):allItems;
    const {pages,current,start,end}=pageWindow(items.length,campCardPage,CLUB_CARD_PAGE_SIZE);
    campCardPage=current;
    if(!items.length){
      const emptyPanel=document.createElement('div');
      emptyPanel.className='panel';
      emptyPanel.innerHTML='<div class="empty">Nenhum campeonato encontrado para este país.</div>';
      host.append(emptyPanel);
      return;
    }
    const grid=document.createElement('div');
    grid.className='club-grid';
    grid.innerHTML=items.slice(start,end).map(c=>`<button type="button" class="club-card" data-camp="${esc(c.id)}">${img(c)||'<span class="club-card-blank" aria-hidden="true">🏆</span>'}<span>${esc(c.nome)}</span><small class="camp-card-sub">${esc(c.pais)} · ${esc(campFormatLabel(c))}</small></button>`).join('');
    host.append(grid);
    grid.querySelectorAll('[data-camp]').forEach(b=>b.onclick=()=>{
      campViewId=b.dataset.camp;
      campTab='classificacao';
      campStandingsState={season:'',round:'',autoRound:true,gamesScope:'round',futuresScope:'round'};
      campLeaderFilter={season:'',club:'',pos:'',query:''};
      render();
      window.scrollTo({top:0});
    });
    if(items.length>CLUB_CARD_PAGE_SIZE){
      const nav=document.createElement('div');nav.className='pagination';nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Paginação de campeonatos');
      nav.innerHTML=`<span class="pagination-summary" role="status">Mostrando ${fmt(start+1)}–${fmt(end)} de ${fmt(items.length)} campeonatos</span><div class="pagination-controls"><button type="button" class="secondary" data-step="-1" ${current===1?'disabled':''}>Anterior</button><span class="page-indicator">Página ${fmt(current)} de ${fmt(pages)}</span><button type="button" class="secondary" data-step="1" ${current===pages?'disabled':''}>Próxima</button></div>`;
      nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{campCardPage=current+Number(b.dataset.step);renderCampGrid();window.scrollTo({top:0})});
      host.append(nav);
    }
  };

  bindLiveFilterCombo(filterBar,'camp_country',countryItems,{allLabel:'Todos',onInput:v=>{campListFilter.country=v;campCardPage=1;renderCampGrid()}});
  filterBar.querySelector('#camp-clear-filters').onclick=()=>{campListFilter={country:''};campCardPage=1;render()};
  renderCampGrid();
}
function campDetail(){
  const campObj=get('campeonatos',campViewId);
  if(!campObj){campViewId='';campCards();return}
  const toolbar=document.createElement('div');
  toolbar.className='page-toolbar';
  toolbar.innerHTML=`<h2 class="club-title">${img(campObj)}${esc(campObj.nome)} <span class="format-pill is-${esc(normalizeCampFormat(campObj.formato))}">${esc(campFormatLabel(campObj))}</span></h2><button type="button" class="secondary">← Voltar para campeonatos</button>`;
  toolbar.querySelector('button').onclick=()=>{campViewId='';render()};
  content.append(toolbar);

  tabs([
    ['classificacao','Classificação'],
    ['artilharia','Artilharia'],
    ['assistencias','Assistências'],
    ['participacoes','Participação em Gols']
  ],campTab,v=>{
    campTab=v;
    render();
  });

  if(campTab==='classificacao')renderCampStandingsTab(campObj);
  else renderCampLeaderTab(campObj,campTab);
}
function renderCampStandingsTab(campObj){
  const campId=campObj.id;
  const seasons=championshipSeasonsList(campId);
  if(!campStandingsState.season||!seasons.includes(campStandingsState.season)){
    campStandingsState.season=defaultStandingsSeason(campId,seasons);
    campStandingsState.autoRound=true;
    campStandingsState.round='';
  }
  const selectedSeason=campStandingsState.season;
  const filledSet=gamesWithLineupSet();
  const seasonRealized=realizedGames(filledSet).filter(j=>j.campeonato_id===campId&&(!selectedSeason||canonicalSeasonKey(gameSeason(j))===selectedSeason));
  const seasonFutures=(data.jogos_futuros||[]).filter(jf=>jf.campeonato_id===campId&&(!selectedSeason||canonicalSeasonKey(jf.temporada)===selectedSeason));
  const rounds=roundOptions(seasonRealized,campId,selectedSeason);

  if(campStandingsState.autoRound){
    const withLineup=seasonRealized.filter(j=>filledSet.has(j.id));
    const lineupRounds=withLineup.length?roundOptions(withLineup,campId,selectedSeason):rounds;
    campStandingsState.round=lineupRounds.length?lineupRounds[lineupRounds.length-1].key:'';
    campStandingsState.autoRound=false;
  }
  if(campStandingsState.round&&!rounds.some(r=>r.key===campStandingsState.round)){
    campStandingsState.round=rounds.length?rounds[rounds.length-1].key:'';
  }
  const selectedRound=campStandingsState.round;
  const roundIdx=selectedRound?rounds.findIndex(r=>r.key===selectedRound):-1;
  const selectedRoundLabel=roundIdx>=0?rounds[roundIdx].label:'';
  const canPrev=rounds.length>0&&(roundIdx===-1||roundIdx>0);
  const canNext=rounds.length>0&&(roundIdx===-1||roundIdx<rounds.length-1);

  const filterBar=document.createElement('div');
  filterBar.className='filters';
  filterBar.innerHTML=`
    <label>Temporada<select id="camp-st-season">${seasons.length?seasons.map(s=>`<option value="${esc(s)}" ${selectedSeason===s?'selected':''}>${esc(s)}</option>`).join(''):'<option value="">Sem jogos</option>'}</select></label>
    <div class="round-filter-group"><label>Rodada<div class="round-nav-row"><button type="button" class="secondary round-nav-btn" id="camp-round-prev" ${canPrev?'':'disabled'}>← Anterior</button><select id="camp-st-round"><option value="">Todas</option>${rounds.map(r=>`<option value="${esc(r.key)}" ${selectedRound===r.key?'selected':''}>${esc(r.label)}</option>`).join('')}</select><button type="button" class="secondary round-nav-btn" id="camp-round-next" ${canNext?'':'disabled'}>Próxima →</button></div></label></div>
  `;
  content.append(filterBar);

  filterBar.querySelector('#camp-st-season').onchange=e=>{
    campStandingsState.season=e.target.value;
    campStandingsState.autoRound=true;
    campStandingsState.round='';
    render();
  };
  filterBar.querySelector('#camp-st-round').onchange=e=>{
    campStandingsState.round=e.target.value;
    campStandingsState.autoRound=false;
    render();
  };
  filterBar.querySelector('#camp-round-prev')?.addEventListener('click',()=>{
    if(!rounds.length)return;
    campStandingsState.autoRound=false;
    campStandingsState.round=roundIdx>0?rounds[roundIdx-1].key:rounds[rounds.length-1].key;
    render();
  });
  filterBar.querySelector('#camp-round-next')?.addEventListener('click',()=>{
    if(!rounds.length)return;
    campStandingsState.autoRound=false;
    campStandingsState.round=roundIdx>=0?rounds[Math.min(rounds.length-1,roundIdx+1)].key:rounds[0].key;
    render();
  });

  const roundIndexMap=new Map(rounds.map((r,idx)=>[r.key,idx]));
  const standingsGames=roundIdx>=0
    ? seasonRealized.filter(j=>{
        const gi=roundIndexMap.get(roundKey(j.rodada));
        return gi!==undefined&&gi<=roundIdx;
      })
    : seasonRealized;

  const extraClubIds=normalizeCampFormat(campObj.formato)==='pontos_corridos'
    ? [...new Set([...seasonRealized.flatMap(j=>[j.casa_id,j.fora_id]),...seasonFutures.flatMap(jf=>[jf.casa_id,jf.fora_id])].filter(Boolean))]
    : [];

  const {rows:standings,rules,hasCustomRules}=computeChampionshipStandings(standingsGames,campObj,{extraClubIds});
  const roundContext=selectedRoundLabel?`Até a rodada ${selectedRoundLabel}`:'Todas as rodadas realizadas';
  const standingsHtml=standings.map((s,idx)=>{
    const club=get('clubes',s.id);
    const sg=s.gf-s.ga;
    const aprov=s.j?(s.p/(3*s.j))*100:0;
    const mgm=s.j?s.gf/s.j:0;
    const mgs=s.j?s.ga/s.j:0;
    return `<tr>
      <td><strong>${idx+1}º</strong></td>
      <td class="standings-logo-cell">${img(club)||'<span class="club-card-blank club-mini-blank" aria-hidden="true">⚽</span>'}</td>
      <td class="col-left"><button type="button" class="link-btn" data-open-club="${esc(s.id)}">${esc(club?.nome||'—')}</button></td>
      <td><strong>${fmt(s.p)}</strong></td>
      <td>${fmt(s.j)}</td>
      <td>${fmt(s.v)}</td>
      <td>${fmt(s.e)}</td>
      <td>${fmt(s.d)}</td>
      <td>${fmt(s.gf)}</td>
      <td>${fmt(s.ga)}</td>
      <td>${sg>0?'+'+fmt(sg):fmt(sg)}</td>
      <td>${pct(aprov)}</td>
      <td>${fmt(mgm,2)}</td>
      <td>${fmt(mgs,2)}</td>
      <td>${fmt(s.cs)}</td>
      <td>${fmt(s.cg)}</td>
    </tr>`;
  }).join('');

  const tieSummary=rules.map(r=>`${r.ordem}º ${r.criterio}`).join(' · ');
  const stPanel=panel(`
    <div class="camp-section-head">
      <div>
        <h2>Classificação${selectedSeason?` · ${esc(selectedSeason)}`:''}</h2>
        <p>${esc(roundContext)} · ${fmt(standingsGames.length)} ${standingsGames.length===1?'jogo considerado':'jogos considerados'}</p>
      </div>
    </div>
    <div class="scroll">
      <table class="standings-table">
        <thead>
          <tr>
            <th>Posição</th>
            <th>Escudo</th>
            <th class="col-left">Clube</th>
            <th>Pontos</th>
            <th>Jogos</th>
            <th>Vitórias</th>
            <th>Empates</th>
            <th>Derrotas</th>
            <th>Gols marcados</th>
            <th>Gols sofridos</th>
            <th>Saldo</th>
            <th>Aproveitamento</th>
            <th title="Média de gols marcados">Média GM</th>
            <th title="Média de gols sofridos">Média GS</th>
            <th>Clean Sheets</th>
            <th>Clean goals</th>
          </tr>
        </thead>
        <tbody>${standingsHtml}</tbody>
      </table>
      ${standings.length?'':'<div class="empty">Nenhuma partida realizada neste filtro.</div>'}
    </div>
    <div class="tiebreakers-footnote">
      <strong>Critérios de desempate${hasCustomRules?'':' (padrão)'}:</strong> ${esc(tieSummary)}
    </div>
  `);
  stPanel.querySelectorAll('[data-open-club]').forEach(btn=>{
    btn.onclick=()=>{
      clubStatsId=btn.dataset.openClub;
      clubView={camp:campId,season:selectedSeason||'current'};
      page='clubes';
      render();
      window.scrollTo({top:0});
    };
  });

  // Jogos realizados abaixo da classificação
  const roundRealized=selectedRound?seasonRealized.filter(j=>roundKey(j.rodada)===selectedRound):seasonRealized;
  const showAllRealized=!selectedRound||campStandingsState.gamesScope==='all';
  const displayedRealized=(showAllRealized?standingsGames:roundRealized)
    .slice()
    .sort((a,b)=>b.data.localeCompare(a.data)||compareRoundsForCamp(b.rodada,a.rodada,campId,selectedSeason)||a.id.localeCompare(b.id));

  const realizedRowsHtml=displayedRealized.map(j=>{
    const hc=get('clubes',j.casa_id), ac=get('clubes',j.fora_id);
    const homeCell=`<span class="leader-club-item">${img(hc)}${esc(gameClubName(j,'casa'))}</span>`;
    const awayCell=`<span class="leader-club-item">${img(ac)}${esc(gameClubName(j,'fora'))}</span>`;
    return `<tr>
      <td>${esc(date(j.data))}</td>
      <td>${esc(j.rodada)}</td>
      <td class="col-left">${homeCell}</td>
      <td><strong>${fmt(j.gols_casa)} x ${fmt(j.gols_fora)}</strong></td>
      <td class="col-left">${awayCell}</td>
      <td class="col-left">${esc(gameStadiumName(j))}</td>
      <td>${isClosedGatesGame(j)?'<span class="muted-tag" title="Público: 0 (Portões fechados)">Portões fechados</span>':(j.publico==null?'—':fmt(j.publico))}</td>
    </tr>`;
  }).join('');

  const realizedPanel=panel(`
    <div class="camp-section-head">
      <div>
        <h3>Jogos realizados (${fmt(displayedRealized.length)})</h3>
        <p>${showAllRealized?(selectedRoundLabel?`Todos os jogos realizados até a rodada ${esc(selectedRoundLabel)}`:'Todos os jogos realizados na temporada'):`Jogos realizados na rodada ${esc(selectedRoundLabel)}`}</p>
      </div>
      ${selectedRound?`<div class="lineup-mode-switch">
        <button type="button" class="lineup-mode-btn${!showAllRealized?' active':''}" data-realized-scope="round">Rodada ${esc(selectedRoundLabel)} (${fmt(roundRealized.length)})</button>
        <button type="button" class="lineup-mode-btn${showAllRealized?' active':''}" data-realized-scope="all">Até rodada ${esc(selectedRoundLabel)} (${fmt(standingsGames.length)})</button>
      </div>`:''}
    </div>
    <div class="scroll">
      <table>
        <thead><tr><th>Data</th><th>Rodada</th><th class="col-left">Casa</th><th>Placar</th><th class="col-left">Fora</th><th class="col-left">Estádio</th><th>Público</th></tr></thead>
        <tbody>${realizedRowsHtml}</tbody>
      </table>
      ${displayedRealized.length?'':'<div class="empty">Nenhum jogo realizado encontrado.</div>'}
    </div>
  `);
  realizedPanel.querySelectorAll('[data-realized-scope]').forEach(btn=>{
    btn.onclick=()=>{campStandingsState.gamesScope=btn.dataset.realizedScope;render()};
  });

  // Jogos futuros abaixo da classificação
  const sortedFutures=seasonFutures.slice().sort((a,b)=>
    compareRoundsForCamp(a.rodada,b.rodada,campId,selectedSeason)
    ||name('clubes',a.casa_id).localeCompare(name('clubes',b.casa_id),'pt-BR')
  );
  const roundFutures=selectedRound?sortedFutures.filter(jf=>roundKey(jf.rodada)===selectedRound):[];
  const useRoundFutures=Boolean(selectedRound&&roundFutures.length&&campStandingsState.futuresScope==='round');
  const displayedFutures=useRoundFutures?roundFutures:sortedFutures;

  const futureRowsHtml=displayedFutures.map(jf=>{
    const hc=get('clubes',jf.casa_id), ac=get('clubes',jf.fora_id);
    const homeCell=`<span class="leader-club-item">${img(hc)}${esc(name('clubes',jf.casa_id))}</span>`;
    const awayCell=`<span class="leader-club-item">${img(ac)}${esc(name('clubes',jf.fora_id))}</span>`;
    const statusHtml=jf.adiado?'<span class="future-status is-warn">Adiado</span>':'<span class="future-status">Futuro</span>';
    return `<tr>
      <td>${esc(jf.rodada)}</td>
      <td class="col-left">${homeCell}</td>
      <td class="col-left">${awayCell}</td>
      <td>${statusHtml}</td>
      <td><button type="button" class="secondary" data-camp-realize-future="${esc(jf.id)}">Informar jogo</button></td>
    </tr>`;
  }).join('');

  const futuresPanel=panel(`
    <div class="camp-section-head">
      <div>
        <h3>Jogos futuros (${fmt(displayedFutures.length)})</h3>
        <p>${useRoundFutures?`Jogos futuros na rodada ${esc(selectedRoundLabel)}`:'Próximos jogos cadastrados para esta temporada'}</p>
      </div>
      ${selectedRound&&roundFutures.length?`<div class="lineup-mode-switch">
        <button type="button" class="lineup-mode-btn${useRoundFutures?' active':''}" data-futures-scope="round">Rodada ${esc(selectedRoundLabel)} (${fmt(roundFutures.length)})</button>
        <button type="button" class="lineup-mode-btn${!useRoundFutures?' active':''}" data-futures-scope="all">Todos (${fmt(sortedFutures.length)})</button>
      </div>`:''}
    </div>
    <div class="scroll">
      <table>
        <thead><tr><th>Rodada</th><th class="col-left">Casa</th><th class="col-left">Fora</th><th>Status</th><th>Ação</th></tr></thead>
        <tbody>${futureRowsHtml}</tbody>
      </table>
      ${displayedFutures.length?'':'<div class="empty">Nenhum jogo futuro cadastrado para esta temporada.</div>'}
    </div>
  `);
  futuresPanel.querySelectorAll('[data-futures-scope]').forEach(btn=>{
    btn.onclick=()=>{campStandingsState.futuresScope=btn.dataset.futuresScope;render()};
  });
  futuresPanel.querySelectorAll('[data-camp-realize-future]').forEach(btn=>{
    btn.onclick=()=>{
      const jf=get('jogos_futuros',btn.dataset.campRealizeFuture);
      if(!jf)return;
      page='jogos';
      openFutureGameForm(jf,'futuros');
    };
  });
}
function renderCampLeaderTab(campObj,mode){
  const campId=campObj.id;
  const seasons=championshipSeasonsList(campId);
  if(campLeaderFilter.season===''&&seasons.length&&!campLeaderFilter._seasonTouched){
    campLeaderFilter.season=defaultStandingsSeason(campId,seasons);
  }
  if(campLeaderFilter.season&&!seasons.includes(campLeaderFilter.season)){
    campLeaderFilter.season=defaultStandingsSeason(campId,seasons);
  }
  const selectedSeason=campLeaderFilter.season;
  const scopeGames=realizedGames().filter(j=>j.campeonato_id===campId&&(!selectedSeason||canonicalSeasonKey(gameSeason(j))===selectedSeason));
  const clubIdsInScope=new Set(scopeGames.flatMap(j=>[j.casa_id,j.fora_id]).filter(Boolean));
  const clubOpts=options('clubes',c=>clubIdsInScope.has(c.id));
  if(campLeaderFilter.club&&!clubOpts.some(c=>c.id===campLeaderFilter.club))campLeaderFilter.club='';
  const posList=PLAYER_POSITIONS.filter(pos=>pos!=='Técnico');

  const filterBar=document.createElement('div');
  filterBar.className='filters camp-leader-filters';
  filterBar.innerHTML=`
    <label>Temporada<select id="cl-season"><option value="">Todas</option>${seasons.map(s=>`<option value="${esc(s)}" ${selectedSeason===s?'selected':''}>${esc(s)}</option>`).join('')}</select></label>
    ${combo('Clube','cl_club',clubOpts,campLeaderFilter.club,true)}
    <label>Posição<select id="cl-pos"><option value="">Todas</option>${posList.map(pos=>`<option value="${esc(pos)}" ${campLeaderFilter.pos===pos?'selected':''}>${esc(pos)}</option>`).join('')}</select></label>
    <label>Jogador<input type="text" id="cl-query" autocomplete="off" placeholder="Buscar por nome..." value="${esc(campLeaderFilter.query)}"></label>
    <button type="button" class="secondary" id="cl-clear">Limpar filtros</button>
  `;
  content.append(filterBar);

  const tableHost=document.createElement('div');
  tableHost.id='camp-leader-host';
  content.append(tableHost);

  const gameById=new Map(scopeGames.map(j=>[j.id,j]));
  const gameIds=new Set(scopeGames.map(j=>j.id));
  const clubFilter=campLeaderFilter.club;

  // Agrega jogos, gols e assistências por jogador no recorte do campeonato/temporada
  const byPlayer=new Map();
  const ensurePlayer=pid=>{
    if(!pid)return null;
    let rec=byPlayer.get(pid);
    if(!rec){
      rec={
        id:pid,
        games:new Set(),
        gols:0,
        assistencias:0,
        goalClubs:new Set(),
        assistClubs:new Set(),
        allClubs:new Set(),
        matchMap:new Map()
      };
      byPlayer.set(pid,rec);
    }
    return rec;
  };
  const ensureMatch=(rec,gameId,clubeId)=>{
    const key=`${gameId}|${clubeId||''}`;
    let m=rec.matchMap.get(key);
    if(!m){
      const g=gameById.get(gameId);
      if(!g)return null;
      m={game:g,clube_id:clubeId||'',gols:0,assistencias:0};
      rec.matchMap.set(key,m);
    }
    return m;
  };

  for(const r of data.jogo_jogadores||[]){
    if(!gameIds.has(r.jogo_id))continue;
    if(clubFilter&&r.clube_id!==clubFilter)continue;
    const rec=ensurePlayer(r.jogador_id);
    if(rec)rec.games.add(r.jogo_id);
  }
  for(const g of data.jogo_gols||[]){
    if(!gameIds.has(g.jogo_id))continue;
    if(clubFilter&&g.clube_id!==clubFilter)continue;
    const qty=Number(g.gols)||0;
    if(qty<=0)continue;
    const rec=ensurePlayer(g.jogador_id);
    if(!rec)continue;
    rec.gols+=qty;
    rec.games.add(g.jogo_id);
    if(g.clube_id){rec.goalClubs.add(g.clube_id);rec.allClubs.add(g.clube_id)}
    const m=ensureMatch(rec,g.jogo_id,g.clube_id);
    if(m)m.gols+=qty;
  }
  for(const a of data.jogo_assistencias||[]){
    if(!gameIds.has(a.jogo_id))continue;
    if(clubFilter&&a.clube_id!==clubFilter)continue;
    const qty=Number(a.assistencias)||0;
    if(qty<=0)continue;
    const rec=ensurePlayer(a.jogador_id);
    if(!rec)continue;
    rec.assistencias+=qty;
    rec.games.add(a.jogo_id);
    if(a.clube_id){rec.assistClubs.add(a.clube_id);rec.allClubs.add(a.clube_id)}
    const m=ensureMatch(rec,a.jogo_id,a.clube_id);
    if(m)m.assistencias+=qty;
  }

  const allEntries=[];
  for(const rec of byPlayer.values()){
    const p=get('jogadores',rec.id);
    if(!p||p.posicao==='Técnico')continue;
    const participacoes=rec.gols+rec.assistencias;
    const metricVal=mode==='artilharia'?rec.gols:mode==='assistencias'?rec.assistencias:participacoes;
    if(metricVal<1)continue;
    const jogos=rec.games.size;
    const avg=jogos?metricVal/jogos:0;
    const relevantClubs=mode==='artilharia'?rec.goalClubs:mode==='assistencias'?rec.assistClubs:rec.allClubs;
    const matches=[...rec.matchMap.values()].filter(m=>mode==='artilharia'?m.gols>0:mode==='assistencias'?m.assistencias>0:(m.gols+m.assistencias)>0);
    allEntries.push({
      player:p,
      jogos,
      gols:rec.gols,
      assistencias:rec.assistencias,
      participacoes,
      metricVal,
      avg,
      clubs:relevantClubs,
      matches
    });
  }

  allEntries.sort((a,b)=>{
    if(b.metricVal!==a.metricVal)return b.metricVal-a.metricVal;
    if(mode==='participacoes'&&b.gols!==a.gols)return b.gols-a.gols;
    if(Math.abs(b.avg-a.avg)>1e-9)return b.avg-a.avg;
    if(a.jogos!==b.jogos)return a.jogos-b.jogos;
    return a.player.nome_popular.localeCompare(b.player.nome_popular,'pt-BR');
  });

  const renderLeaderTable=()=>{
    const q=normalizeText(campLeaderFilter.query);
    const pos=campLeaderFilter.pos;
    const visible=allEntries.filter(e=>{
      if(pos&&e.player.posicao!==pos)return false;
      if(q){
        const hay=normalizeText(`${e.player.nome_popular||''} ${e.player.nome_completo||''}`);
        if(!hay.includes(q))return false;
      }
      return true;
    });

    const headingTitle=mode==='artilharia'?'Artilharia':mode==='assistencias'?'Assistências':'Participação em Gols';
    const headingSub=mode==='artilharia'
      ?'Jogadores com 1 ou mais gols. Clique em um jogador para ver os jogos em que ele marcou.'
      :mode==='assistencias'
        ?'Jogadores com 1 ou mais assistências. Clique em um jogador para ver os jogos em que ele deu assistência.'
        :'Jogadores com 1 ou mais participações em gols (Gols + Assistências). Clique em um jogador para ver os jogos.';

    const headCols=mode==='artilharia'
      ? '<th>Ranking</th><th>Foto</th><th class="col-left">Jogador</th><th class="col-left">Posição</th><th class="col-left">Clube</th><th>Jogos</th><th>Gols</th><th>Média</th>'
      : mode==='assistencias'
        ? '<th>Ranking</th><th>Foto</th><th class="col-left">Jogador</th><th class="col-left">Posição</th><th class="col-left">Clube</th><th>Jogos</th><th>Assistências</th><th>Média</th>'
        : '<th>Ranking</th><th>Foto</th><th class="col-left">Jogador</th><th class="col-left">Posição</th><th class="col-left">Clube</th><th>Jogos</th><th>Gols</th><th>Assistências</th><th>Participações</th><th>Média</th>';

    const rowsHtml=visible.map((e,idx)=>{
      const p=e.player;
      const photoHtml=img(p)?`<span class="leader-photo">${img(p)}</span>`:`<span class="player-blank leader-photo-blank" data-lazy-player-cell="${esc(p.id)}" aria-hidden="true"></span>`;
      const clubsHtml=formatPlayerClubsCell(p,e.clubs);
      const statCellsHtml=mode==='artilharia'
        ? `<td>${fmt(e.jogos)}</td><td><strong>${fmt(e.gols)}</strong></td><td>${e.jogos?fmt(e.avg,2):'—'}</td>`
        : mode==='assistencias'
          ? `<td>${fmt(e.jogos)}</td><td><strong>${fmt(e.assistencias)}</strong></td><td>${e.jogos?fmt(e.avg,2):'—'}</td>`
          : `<td>${fmt(e.jogos)}</td><td>${fmt(e.gols)}</td><td>${fmt(e.assistencias)}</td><td><strong>${fmt(e.participacoes)}</strong></td><td>${e.jogos?fmt(e.avg,2):'—'}</td>`;
      return `<tr class="leader-row" tabindex="0" role="button" data-leader-idx="${idx}" title="Clique para ver os jogos">
        <td><strong>${idx+1}º</strong></td>
        <td class="leader-photo-cell">${photoHtml}</td>
        <td class="col-left"><strong>${esc(p.nome_popular)}</strong></td>
        <td class="col-left">${esc(p.posicao||'—')}</td>
        <td class="col-left">${clubsHtml}</td>
        ${statCellsHtml}
      </tr>`;
    }).join('');

    tableHost.innerHTML=`
      <div class="panel">
        <div class="camp-section-head">
          <div>
            <h2>${esc(headingTitle)}${selectedSeason?` · ${esc(selectedSeason)}`:' · Todas as temporadas'}</h2>
            <p>${esc(headingSub)}</p>
          </div>
          <span class="future-pill"><strong>${fmt(visible.length)}</strong> ${visible.length===1?'jogador':'jogadores'}</span>
        </div>
        <div class="scroll">
          <table class="leader-table">
            <thead><tr>${headCols}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          ${visible.length?'':'<div class="empty">Nenhum jogador encontrado com os filtros selecionados.</div>'}
        </div>
      </div>
    `;
    tableHost.querySelectorAll('[data-leader-idx]').forEach(tr=>{
      const open=()=>{
        const entry=visible[Number(tr.dataset.leaderIdx)];
        if(entry)openCampPlayerGamesDialog(entry,mode,campObj,selectedSeason||'Todas as temporadas');
      };
      tr.onclick=open;
      tr.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();open()}};
    });
    ensureImagesLoaded('jogadores',visible.map(e=>e.player.id));
  };

  filterBar.querySelector('#cl-season').onchange=e=>{
    campLeaderFilter.season=e.target.value;
    campLeaderFilter._seasonTouched=true;
    render();
  };
  bindCombo(filterBar,'cl_club',clubOpts,v=>{
    campLeaderFilter.club=v;
    render();
  },true);
  filterBar.querySelector('#cl-pos').onchange=e=>{
    campLeaderFilter.pos=e.target.value;
    renderLeaderTable();
  };
  filterBar.querySelector('#cl-query').addEventListener('input',e=>{
    campLeaderFilter.query=e.target.value;
    renderLeaderTable();
  });
  filterBar.querySelector('#cl-clear').onclick=()=>{
    campLeaderFilter={season:defaultStandingsSeason(campId,seasons),club:'',pos:'',query:'',_seasonTouched:false};
    render();
  };

  renderLeaderTable();
}
function openDuoEventsDialog(duo,mode,seasonLabel,campObj){
  document.querySelector('#camp-player-games-dialog')?.remove();
  const dialog=document.createElement('dialog');
  dialog.id='camp-player-games-dialog';
  dialog.className='camp-player-dialog';
  const showCampCol=!campObj;
  const titleText=mode==='combined'
    ? `${duo.first.nome_popular} + ${duo.second.nome_popular}`
    : `${duo.assister.nome_popular} → ${duo.scorer.nome_popular}`;
  const subtitleText=mode==='combined'
    ? `Gols em conjunto (${duo.first.nome_popular} → ${duo.second.nome_popular}: ${fmt(duo.firstToSecond)} · ${duo.second.nome_popular} → ${duo.first.nome_popular}: ${fmt(duo.secondToFirst)})`
    : `Assistências de ${duo.assister.nome_popular} para gols de ${duo.scorer.nome_popular}`;
  const evRows=duo.events.slice().sort((a,b)=>b.game.data.localeCompare(a.game.data)||b.game.id.localeCompare(a.game.id));
  const campTh=showCampCol?'<th class="col-left">Campeonato</th>':'';
  const bodyHtml=evRows.map(ev=>{
    const g=ev.game;
    const matchText=`${esc(gameClubName(g,'casa'))} <strong>${fmt(g.gols_casa)} x ${fmt(g.gols_fora)}</strong> ${esc(gameClubName(g,'fora'))}`;
    const clubObj=get('clubes',ev.clube_id);
    const campTd=showCampCol?`<td class="col-left">${esc(name('campeonatos',g.campeonato_id))}</td>`:'';
    return `<tr>
      <td>${esc(date(g.data))}</td>
      ${campTd}
      <td>${esc(g.rodada)}</td>
      <td class="col-left">${matchText}</td>
      <td class="col-left"><span class="leader-club-item">${img(clubObj)}${esc(clubObj?.nome||'—')}</span></td>
      <td class="col-left">${esc(ev.assister?.nome_popular||'—')}</td>
      <td class="col-left"><strong>${esc(ev.scorer?.nome_popular||'—')}</strong></td>
    </tr>`;
  }).join('');
  dialog.innerHTML=`
    <div class="dialog-header">
      <div class="camp-player-dialog-head">
        <div class="duo-avatars">
          <span class="camp-player-dialog-photo">${playerAvatarMarkup(mode==='combined'?duo.first:duo.assister)}</span>
          <span class="camp-player-dialog-photo">${playerAvatarMarkup(mode==='combined'?duo.second:duo.scorer)}</span>
        </div>
        <div>
          <h2>${esc(titleText)}</h2>
          <p>${esc(subtitleText)}${campObj?` · ${esc(campObj.nome)}`:''}${seasonLabel?` · ${esc(seasonLabel)}`:''}</p>
          <p class="camp-player-dialog-summary">${fmt(duo.jogosJuntos)} ${duo.jogosJuntos===1?'jogo juntos':'jogos juntos'} · ${fmt(duo.totalGols)} ${duo.totalGols===1?'gol em conjunto':'gols em conjunto'}</p>
        </div>
      </div>
      <button type="button" class="secondary dialog-close" aria-label="Fechar">×</button>
    </div>
    <div class="scroll camp-player-dialog-table">
      <table>
        <thead><tr><th>Data</th>${campTh}<th>Rodada</th><th class="col-left">Partida</th><th class="col-left">Clube</th><th class="col-left">Assistência</th><th class="col-left">Autor do gol</th></tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
    <div class="actions"><button type="button" class="secondary" data-close-dialog>Fechar</button></div>
  `;
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove());
  dialog.querySelector('.dialog-close').onclick=()=>dialog.close();
  dialog.querySelector('[data-close-dialog]').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.showModal();
}
function computeAttackDuos(scopeGames,clubFilter='',playCountryFilter=''){
  const gameById=new Map(scopeGames.map(j=>[j.id,j]));
  const gameIds=new Set(scopeGames.map(j=>j.id));
  const playCountryQ=normalizeText(playCountryFilter);
  const matchesClub=cid=>{
    if(clubFilter&&cid!==clubFilter)return false;
    if(playCountryQ&&!normalizeText(get('clubes',cid)?.pais).includes(playCountryQ))return false;
    return true;
  };
  const gameClubPlayers=new Map();
  for(const r of data.jogo_jogadores||[]){
    if(!gameIds.has(r.jogo_id))continue;
    if(!matchesClub(r.clube_id))continue;
    const key=`${r.jogo_id}|${r.clube_id||''}`;
    let set=gameClubPlayers.get(key);
    if(!set){set=new Set();gameClubPlayers.set(key,set)}
    set.add(r.jogador_id);
  }
  const combinedMap=new Map();
  const directedMap=new Map();
  for(const ev of data.jogo_gol_eventos||[]){
    if(!ev.assistente_id||!ev.autor_id||ev.assistente_id===ev.autor_id)continue;
    if(!gameIds.has(ev.jogo_id))continue;
    if(!matchesClub(ev.clube_id))continue;
    const g=gameById.get(ev.jogo_id);
    const scorer=get('jogadores',ev.autor_id);
    const assister=get('jogadores',ev.assistente_id);
    if(!g||!scorer||!assister)continue;
    if(scorer.posicao==='Técnico'||assister.posicao==='Técnico')continue;

    const cmp=scorer.nome_popular.localeCompare(assister.nome_popular,'pt-BR')||scorer.id.localeCompare(assister.id);
    const [first,second]=cmp<=0?[scorer,assister]:[assister,scorer];
    const cKey=`${first.id}|${second.id}`;
    let cRec=combinedMap.get(cKey);
    if(!cRec){
      cRec={key:cKey,first,second,totalGols:0,firstToSecond:0,secondToFirst:0,clubs:new Set(),goalGames:new Set(),events:[]};
      combinedMap.set(cKey,cRec);
    }
    cRec.totalGols++;
    if(assister.id===first.id)cRec.firstToSecond++;
    else cRec.secondToFirst++;
    if(ev.clube_id)cRec.clubs.add(ev.clube_id);
    cRec.goalGames.add(ev.jogo_id);
    cRec.events.push({game:g,clube_id:ev.clube_id,assister,scorer});

    const dKey=`${assister.id}|${scorer.id}`;
    let dRec=directedMap.get(dKey);
    if(!dRec){
      dRec={key:dKey,assister,scorer,totalGols:0,clubs:new Set(),goalGames:new Set(),events:[]};
      directedMap.set(dKey,dRec);
    }
    dRec.totalGols++;
    if(ev.clube_id)dRec.clubs.add(ev.clube_id);
    dRec.goalGames.add(ev.jogo_id);
    dRec.events.push({game:g,clube_id:ev.clube_id,assister,scorer});
  }

  const countGamesTogether=(idA,idB,goalGames)=>{
    const gamesSet=new Set(goalGames);
    for(const [key,players] of gameClubPlayers){
      if(players.has(idA)&&players.has(idB))gamesSet.add(key.split('|')[0]);
    }
    return gamesSet.size;
  };
  const combined=[...combinedMap.values()].map(r=>({
    ...r,
    jogosJuntos:countGamesTogether(r.first.id,r.second.id,r.goalGames)
  })).sort((a,b)=>
    b.totalGols-a.totalGols
    ||a.jogosJuntos-b.jogosJuntos
    ||a.first.nome_popular.localeCompare(b.first.nome_popular,'pt-BR')
    ||a.second.nome_popular.localeCompare(b.second.nome_popular,'pt-BR')
  );
  const directed=[...directedMap.values()].map(r=>({
    ...r,
    jogosJuntos:countGamesTogether(r.assister.id,r.scorer.id,r.goalGames)
  })).sort((a,b)=>
    b.totalGols-a.totalGols
    ||a.jogosJuntos-b.jogosJuntos
    ||a.assister.nome_popular.localeCompare(b.assister.nome_popular,'pt-BR')
    ||a.scorer.nome_popular.localeCompare(b.scorer.nome_popular,'pt-BR')
  );
  return {combined,directed};
}
function formatDuoClubsCell(p1,p2,clubIdSet){
  const ids=[...clubIdSet].filter(Boolean);
  const sharedCurrent=p1?.clube_id&&p1.clube_id===p2?.clube_id?p1.clube_id:'';
  const currentSet=new Set([p1?.clube_id,p2?.clube_id].filter(Boolean));
  ids.sort((a,b)=>(b===sharedCurrent?2:currentSet.has(b)?1:0)-(a===sharedCurrent?2:currentSet.has(a)?1:0)||name('clubes',a).localeCompare(name('clubes',b),'pt-BR'));
  return ids.map(cid=>{
    const c=get('clubes',cid);
    const label=esc(c?.nome||'—');
    const isCurrent=sharedCurrent?cid===sharedCurrent:currentSet.has(cid);
    return `<span class="leader-club-item">${img(c)}${isCurrent?`<strong>${label}</strong>`:label}</span>`;
  }).join('<span class="leader-club-sep"> / </span>')||'—';
}
function jogadoresPage(){
  content.innerHTML='';
  tabs([
    ['artilharia','Artilharia'],
    ['assistencias','Assistências'],
    ['participacoes','Participação em gols'],
    ['duplas','Duplas de ataque']
  ],jogadoresTab,v=>{
    jogadoresTab=v;
    render();
  });

  const allRealized=realizedGames();
  const campItems=options('campeonatos');
  if(jogadoresFilter.camp&&!get('campeonatos',jogadoresFilter.camp))jogadoresFilter.camp='';
  const selectedCampObj=jogadoresFilter.camp?get('campeonatos',jogadoresFilter.camp):null;
  const campScopeGames=allRealized.filter(j=>!jogadoresFilter.camp||j.campeonato_id===jogadoresFilter.camp);
  const campScopeCamps=selectedCampObj?[selectedCampObj]:(data.campeonatos||[]);
  const currentSeasons=[...new Set(campScopeCamps.map(c=>canonicalSeasonKey(seasonOf(todayIso(),c))))].filter(Boolean);
  const allSeasons=[...new Set(campScopeGames.map(j=>canonicalSeasonKey(gameSeason(j))))]
    .filter(Boolean)
    .sort((a,b)=>(seasonStartYear(b)||0)-(seasonStartYear(a)||0)||b.localeCompare(a,'pt-BR'));
  if(jogadoresFilter.season&&jogadoresFilter.season!=='current'&&!allSeasons.includes(jogadoresFilter.season)){
    jogadoresFilter.season='current';
  }
  const currentYear=todayIso().slice(0,4);
  const allYears=[...new Set(campScopeGames.map(j=>String(j.data||'').slice(0,4)).filter(y=>/^\d{4}$/.test(y)))]
    .sort((a,b)=>b.localeCompare(a,'pt-BR'));
  if(jogadoresFilter.year&&jogadoresFilter.year!=='current'&&!allYears.includes(jogadoresFilter.year)){
    jogadoresFilter.year='current';
  }
  const isYearMode=jogadoresFilter.periodMode==='year';
  const clubOpts=jogadoresFilter.camp?matchClubOptions(jogadoresFilter.camp):options('clubes');
  if(jogadoresFilter.club&&!clubOpts.some(c=>c.id===jogadoresFilter.club))jogadoresFilter.club='';
  const playCountryItems=uniqueLabeledOptions(clubOpts.map(c=>get('clubes',c.id)?.pais));
  const nationalityItems=uniqueLabeledOptions((data.jogadores||[]).filter(p=>p.posicao!=='Técnico').map(p=>p.nacionalidade));
  const posList=PLAYER_POSITIONS.filter(pos=>pos!=='Técnico');

  const seasonLabel=isYearMode
    ? (jogadoresFilter.year==='current'
        ? `Ano atual (${currentYear})`
        : jogadoresFilter.year
          ? `Ano ${jogadoresFilter.year}`
          : 'Todos os anos')
    : (jogadoresFilter.season==='current'
        ? `Temporada atual (${currentSeasons.join(' · ')||canonicalSeasonKey(seasonOf(todayIso()))})`
        : jogadoresFilter.season
          ? jogadoresFilter.season
          : 'Todas as temporadas');

  const periodSelectMarkup=isYearMode
    ? `<label>Ano<select id="jg-year"><option value="current" ${jogadoresFilter.year==='current'?'selected':''}>Atual (${esc(currentYear)})</option><option value="" ${jogadoresFilter.year===''?'selected':''}>Todos</option>${allYears.map(y=>`<option value="${esc(y)}" ${jogadoresFilter.year===y?'selected':''}>${esc(y)}</option>`).join('')}</select></label>`
    : `<label>Temporada<select id="jg-season"><option value="current" ${jogadoresFilter.season==='current'?'selected':''}>Atual (${esc(currentSeasons.join(' · ')||canonicalSeasonKey(seasonOf(todayIso())))})</option><option value="" ${jogadoresFilter.season===''?'selected':''}>Todas</option>${allSeasons.map(s=>`<option value="${esc(s)}" ${jogadoresFilter.season===s?'selected':''}>${esc(s)}</option>`).join('')}</select></label>`;

  const filterBar=document.createElement('div');
  filterBar.className='filters camp-leader-filters';
  filterBar.innerHTML=`
    <div class="jg-period-slicer">
      <span class="jg-slicer-label">Visualizar por</span>
      <div class="lineup-mode-switch" role="tablist" aria-label="Agrupar por temporada ou ano">
        <button type="button" role="tab" class="lineup-mode-btn${!isYearMode?' active':''}" data-jg-period="season" aria-selected="${!isYearMode}">Por temporada</button>
        <button type="button" role="tab" class="lineup-mode-btn${isYearMode?' active':''}" data-jg-period="year" aria-selected="${isYearMode}">Por ano</button>
      </div>
    </div>
    ${periodSelectMarkup}
    ${combo('Campeonato','jg_camp',campItems,jogadoresFilter.camp,true)}
    ${liveFilterCombo('País onde joga','jg_play_country',jogadoresFilter.playCountry,'Todos · digite para filtrar')}
    ${combo('Clube','jg_club',clubOpts,jogadoresFilter.club,true)}
    ${liveFilterCombo('Nacionalidade','jg_nationality',jogadoresFilter.nationality,'Todas · digite para filtrar')}
    <label>Posição<select id="jg-pos"><option value="">Todas</option>${posList.map(pos=>`<option value="${esc(pos)}" ${jogadoresFilter.pos===pos?'selected':''}>${esc(pos)}</option>`).join('')}</select></label>
    <label>Jogador<input type="text" id="jg-query" autocomplete="off" placeholder="Buscar por nome..." value="${esc(jogadoresFilter.query)}"></label>
    <button type="button" class="secondary" id="jg-clear">Limpar filtros</button>
  `;
  content.append(filterBar);

  const host=document.createElement('div');
  host.id='jogadores-ranking-host';
  content.append(host);

  const matchesPeriod=j=>{
    if(isYearMode){
      if(!jogadoresFilter.year)return true;
      const gy=String(j.data||'').slice(0,4);
      if(jogadoresFilter.year==='current')return gy===currentYear;
      return gy===jogadoresFilter.year;
    }
    if(!jogadoresFilter.season)return true;
    const gs=canonicalSeasonKey(gameSeason(j));
    if(jogadoresFilter.season==='current'){
      return gs===canonicalSeasonKey(seasonOf(todayIso(),get('campeonatos',j.campeonato_id)));
    }
    return gs===jogadoresFilter.season;
  };
  const scopeGames=campScopeGames.filter(matchesPeriod);
  const clubFilter=jogadoresFilter.club;

  let renderContent=()=>{};
  if(jogadoresTab==='duplas'){
    let cachedPlayCountry=null, cachedDuos=null;
    const getDuos=playCountryQ=>{
      if(cachedDuos&&cachedPlayCountry===playCountryQ)return cachedDuos;
      cachedPlayCountry=playCountryQ;
      cachedDuos=computeAttackDuos(scopeGames,clubFilter,playCountryQ);
      return cachedDuos;
    };
    renderContent=()=>{
      const q=normalizeText(jogadoresFilter.query);
      const pos=jogadoresFilter.pos;
      const playCountryQ=normalizeText(jogadoresFilter.playCountry);
      const natQ=normalizeText(jogadoresFilter.nationality);
      const {combined,directed}=getDuos(playCountryQ);
      const isCombined=duplasMode==='combined';
      const source=isCombined?combined:directed;
      const visible=source.filter(d=>{
        const p1=isCombined?d.first:d.assister;
        const p2=isCombined?d.second:d.scorer;
        if(pos&&p1.posicao!==pos&&p2.posicao!==pos)return false;
        if(natQ&&!normalizeText(p1.nacionalidade).includes(natQ)&&!normalizeText(p2.nacionalidade).includes(natQ))return false;
        if(q){
          const hay=normalizeText(`${p1.nome_popular||''} ${p1.nome_completo||''} ${p2.nome_popular||''} ${p2.nome_completo||''}`);
          if(!hay.includes(q))return false;
        }
        return true;
      });

      const headCols=isCombined
        ? '<th>Ranking</th><th class="col-left">Dupla (ordem alfabética)</th><th class="col-left">Clube</th><th>Jogos juntos</th><th>Gols em conjunto</th><th class="col-left">Detalhe</th>'
        : '<th>Ranking</th><th class="col-left">Assistência</th><th class="col-left">Autor do gol</th><th class="col-left">Clube</th><th>Jogos juntos</th><th>Gols</th>';

      const rowsHtml=visible.map((d,idx)=>{
        const p1=isCombined?d.first:d.assister;
        const p2=isCombined?d.second:d.scorer;
        const ph1=img(p1)?`<span class="leader-photo">${img(p1)}</span>`:`<span class="player-blank leader-photo-blank" data-lazy-player-cell="${esc(p1.id)}" aria-hidden="true"></span>`;
        const ph2=img(p2)?`<span class="leader-photo">${img(p2)}</span>`:`<span class="player-blank leader-photo-blank" data-lazy-player-cell="${esc(p2.id)}" aria-hidden="true"></span>`;
        const clubsHtml=formatDuoClubsCell(p1,p2,d.clubs);
        if(isCombined){
          const parts=[];
          if(d.firstToSecond)parts.push(`${d.first.nome_popular} → ${d.second.nome_popular}: ${fmt(d.firstToSecond)}`);
          if(d.secondToFirst)parts.push(`${d.second.nome_popular} → ${d.first.nome_popular}: ${fmt(d.secondToFirst)}`);
          return `<tr class="leader-row" tabindex="0" role="button" data-duo-idx="${idx}" title="Clique para ver os jogos da dupla">
            <td><strong>${idx+1}º</strong></td>
            <td class="col-left"><div class="duo-cell"><div class="duo-avatars">${ph1}${ph2}</div><div><strong>${esc(p1.nome_popular)} + ${esc(p2.nome_popular)}</strong><small class="duo-pos-sub">${esc(p1.posicao||'—')} · ${esc(p2.posicao||'—')}</small></div></div></td>
            <td class="col-left">${clubsHtml}</td>
            <td>${fmt(d.jogosJuntos)}</td>
            <td><strong>${fmt(d.totalGols)}</strong></td>
            <td class="col-left"><small class="duo-detail-txt">${esc(parts.join(' · '))}</small></td>
          </tr>`;
        }
        return `<tr class="leader-row" tabindex="0" role="button" data-duo-idx="${idx}" title="Clique para ver os jogos">
          <td><strong>${idx+1}º</strong></td>
          <td class="col-left"><div class="duo-person">${ph1}<div><strong>${esc(p1.nome_popular)}</strong><small class="duo-pos-sub">${esc(p1.posicao||'—')}</small></div></div></td>
          <td class="col-left"><div class="duo-person">${ph2}<div><strong>${esc(p2.nome_popular)}</strong><small class="duo-pos-sub">${esc(p2.posicao||'—')}</small></div></div></td>
          <td class="col-left">${clubsHtml}</td>
          <td>${fmt(d.jogosJuntos)}</td>
          <td><strong>${fmt(d.totalGols)}</strong></td>
        </tr>`;
      }).join('');

      host.innerHTML=`
        <div class="panel">
          <div class="camp-section-head">
            <div>
              <h2>Duplas de ataque · ${esc(seasonLabel)}${selectedCampObj?` · ${esc(selectedCampObj.nome)}`:''}</h2>
              <p>${isCombined?'Soma os gols em que os dois jogadores participaram juntos (independente de quem deu a assistência e quem marcou).':'Exibe exatamente quem deu a assistência e quem marcou o gol.'}</p>
            </div>
            <div class="lineup-mode-switch" role="tablist" aria-label="Modo de exibição das duplas">
              <button type="button" role="tab" class="lineup-mode-btn${isCombined?' active':''}" data-duo-mode="combined" aria-selected="${isCombined}">Combinado (A + B)</button>
              <button type="button" role="tab" class="lineup-mode-btn${!isCombined?' active':''}" data-duo-mode="directed" aria-selected="${!isCombined}">Assistência → Gol</button>
            </div>
          </div>
          <div class="scroll">
            <table class="leader-table">
              <thead><tr>${headCols}</tr></thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            ${visible.length?'':'<div class="empty">Nenhuma dupla de ataque registrada neste filtro. Ao cadastrar jogos, informe o autor do gol e o assistente na mesma linha para contabilizar as duplas.</div>'}
          </div>
        </div>
      `;
      host.querySelectorAll('[data-duo-mode]').forEach(btn=>{
        btn.onclick=()=>{duplasMode=btn.dataset.duoMode;renderContent()};
      });
      host.querySelectorAll('[data-duo-idx]').forEach(tr=>{
        const open=()=>{
          const entry=visible[Number(tr.dataset.duoIdx)];
          if(entry)openDuoEventsDialog(entry,duplasMode,seasonLabel,selectedCampObj);
        };
        tr.onclick=open;
        tr.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();open()}};
      });
      const lazyIds=[...new Set(visible.flatMap(d=>isCombined?[d.first.id,d.second.id]:[d.assister.id,d.scorer.id]))];
      ensureImagesLoaded('jogadores',lazyIds);
    };
  }else{
    const mode=jogadoresTab;
    const gameById=new Map(scopeGames.map(j=>[j.id,j]));
    const gameIds=new Set(scopeGames.map(j=>j.id));
    let cachedPlayCountry=null, cachedEntries=null;
    const getEntries=playCountryQ=>{
      if(cachedEntries&&cachedPlayCountry===playCountryQ)return cachedEntries;
      cachedPlayCountry=playCountryQ;
      const matchesClub=cid=>{
        if(clubFilter&&cid!==clubFilter)return false;
        if(playCountryQ&&!normalizeText(get('clubes',cid)?.pais).includes(playCountryQ))return false;
        return true;
      };
      const byPlayer=new Map();
      const ensurePlayer=pid=>{
        if(!pid)return null;
        let rec=byPlayer.get(pid);
        if(!rec){
          rec={id:pid,games:new Set(),gols:0,assistencias:0,goalClubs:new Set(),assistClubs:new Set(),allClubs:new Set(),matchMap:new Map()};
          byPlayer.set(pid,rec);
        }
        return rec;
      };
      const ensureMatch=(rec,gameId,clubeId)=>{
        const key=`${gameId}|${clubeId||''}`;
        let m=rec.matchMap.get(key);
        if(!m){
          const g=gameById.get(gameId);
          if(!g)return null;
          m={game:g,clube_id:clubeId||'',gols:0,assistencias:0};
          rec.matchMap.set(key,m);
        }
        return m;
      };
      for(const r of data.jogo_jogadores||[]){
        if(!gameIds.has(r.jogo_id))continue;
        if(!matchesClub(r.clube_id))continue;
        const rec=ensurePlayer(r.jogador_id);
        if(rec)rec.games.add(r.jogo_id);
      }
      for(const g of data.jogo_gols||[]){
        if(!gameIds.has(g.jogo_id))continue;
        if(!matchesClub(g.clube_id))continue;
        const qty=Number(g.gols)||0;
        if(qty<=0)continue;
        const rec=ensurePlayer(g.jogador_id);
        if(!rec)continue;
        rec.gols+=qty;
        rec.games.add(g.jogo_id);
        if(g.clube_id){rec.goalClubs.add(g.clube_id);rec.allClubs.add(g.clube_id)}
        const m=ensureMatch(rec,g.jogo_id,g.clube_id);
        if(m)m.gols+=qty;
      }
      for(const a of data.jogo_assistencias||[]){
        if(!gameIds.has(a.jogo_id))continue;
        if(!matchesClub(a.clube_id))continue;
        const qty=Number(a.assistencias)||0;
        if(qty<=0)continue;
        const rec=ensurePlayer(a.jogador_id);
        if(!rec)continue;
        rec.assistencias+=qty;
        rec.games.add(a.jogo_id);
        if(a.clube_id){rec.assistClubs.add(a.clube_id);rec.allClubs.add(a.clube_id)}
        const m=ensureMatch(rec,a.jogo_id,a.clube_id);
        if(m)m.assistencias+=qty;
      }
      const list=[];
      for(const rec of byPlayer.values()){
        const p=get('jogadores',rec.id);
        if(!p||p.posicao==='Técnico')continue;
        const participacoes=rec.gols+rec.assistencias;
        const metricVal=mode==='artilharia'?rec.gols:mode==='assistencias'?rec.assistencias:participacoes;
        if(metricVal<1)continue;
        const jogos=rec.games.size;
        const avg=jogos?metricVal/jogos:0;
        const relevantClubs=mode==='artilharia'?rec.goalClubs:mode==='assistencias'?rec.assistClubs:rec.allClubs;
        const matches=[...rec.matchMap.values()].filter(m=>mode==='artilharia'?m.gols>0:mode==='assistencias'?m.assistencias>0:(m.gols+m.assistencias)>0);
        list.push({player:p,jogos,gols:rec.gols,assistencias:rec.assistencias,participacoes,metricVal,avg,clubs:relevantClubs,matches});
      }
      list.sort((a,b)=>{
        if(b.metricVal!==a.metricVal)return b.metricVal-a.metricVal;
        if(mode==='participacoes'&&b.gols!==a.gols)return b.gols-a.gols;
        if(Math.abs(b.avg-a.avg)>1e-9)return b.avg-a.avg;
        if(a.jogos!==b.jogos)return a.jogos-b.jogos;
        return a.player.nome_popular.localeCompare(b.player.nome_popular,'pt-BR');
      });
      cachedEntries=list;
      return list;
    };

    renderContent=()=>{
      const q=normalizeText(jogadoresFilter.query);
      const pos=jogadoresFilter.pos;
      const playCountryQ=normalizeText(jogadoresFilter.playCountry);
      const natQ=normalizeText(jogadoresFilter.nationality);
      const allEntries=getEntries(playCountryQ);
      const visible=allEntries.filter(e=>{
        if(pos&&e.player.posicao!==pos)return false;
        if(natQ&&!normalizeText(e.player.nacionalidade).includes(natQ))return false;
        if(q){
          const hay=normalizeText(`${e.player.nome_popular||''} ${e.player.nome_completo||''}`);
          if(!hay.includes(q))return false;
        }
        return true;
      });
      const headingTitle=mode==='artilharia'?'Artilharia':mode==='assistencias'?'Assistências':'Participação em gols';
      const headingSub=mode==='artilharia'
        ?'Jogadores com 1 ou mais gols. Clique em um jogador para ver os jogos em que marcou.'
        :mode==='assistencias'
          ?'Jogadores com 1 ou mais assistências. Clique em um jogador para ver os jogos em que deu assistência.'
          :'Jogadores com 1 ou mais participações em gols (Gols + Assistências). Clique em um jogador para ver os jogos.';
      const headCols=mode==='artilharia'
        ? '<th>Ranking</th><th>Foto</th><th class="col-left">Jogador</th><th class="col-left">Posição</th><th class="col-left">Clube</th><th>Jogos</th><th>Gols</th><th>Média</th>'
        : mode==='assistencias'
          ? '<th>Ranking</th><th>Foto</th><th class="col-left">Jogador</th><th class="col-left">Posição</th><th class="col-left">Clube</th><th>Jogos</th><th>Assistências</th><th>Média</th>'
          : '<th>Ranking</th><th>Foto</th><th class="col-left">Jogador</th><th class="col-left">Posição</th><th class="col-left">Clube</th><th>Jogos</th><th>Gols</th><th>Assistências</th><th>Participações</th><th>Média</th>';
      const rowsHtml=visible.map((e,idx)=>{
        const p=e.player;
        const photoHtml=img(p)?`<span class="leader-photo">${img(p)}</span>`:`<span class="player-blank leader-photo-blank" data-lazy-player-cell="${esc(p.id)}" aria-hidden="true"></span>`;
        const clubsHtml=formatPlayerClubsCell(p,e.clubs);
        const statCellsHtml=mode==='artilharia'
          ? `<td>${fmt(e.jogos)}</td><td><strong>${fmt(e.gols)}</strong></td><td>${e.jogos?fmt(e.avg,2):'—'}</td>`
          : mode==='assistencias'
            ? `<td>${fmt(e.jogos)}</td><td><strong>${fmt(e.assistencias)}</strong></td><td>${e.jogos?fmt(e.avg,2):'—'}</td>`
            : `<td>${fmt(e.jogos)}</td><td>${fmt(e.gols)}</td><td>${fmt(e.assistencias)}</td><td><strong>${fmt(e.participacoes)}</strong></td><td>${e.jogos?fmt(e.avg,2):'—'}</td>`;
        return `<tr class="leader-row" tabindex="0" role="button" data-jg-idx="${idx}" title="Clique para ver os jogos">
          <td><strong>${idx+1}º</strong></td>
          <td class="leader-photo-cell">${photoHtml}</td>
          <td class="col-left"><strong>${esc(p.nome_popular)}</strong>${p.nacionalidade?`<small class="duo-pos-sub">${esc(p.nacionalidade)}</small>`:''}</td>
          <td class="col-left">${esc(p.posicao||'—')}</td>
          <td class="col-left">${clubsHtml}</td>
          ${statCellsHtml}
        </tr>`;
      }).join('');
      host.innerHTML=`
        <div class="panel">
          <div class="camp-section-head">
            <div>
              <h2>${esc(headingTitle)} · ${esc(seasonLabel)}${selectedCampObj?` · ${esc(selectedCampObj.nome)}`:''}</h2>
              <p>${esc(headingSub)}</p>
            </div>
            <span class="future-pill"><strong>${fmt(visible.length)}</strong> ${visible.length===1?'jogador':'jogadores'}</span>
          </div>
          <div class="scroll">
            <table class="leader-table">
              <thead><tr>${headCols}</tr></thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            ${visible.length?'':'<div class="empty">Nenhum jogador encontrado com os filtros selecionados.</div>'}
          </div>
        </div>
      `;
      host.querySelectorAll('[data-jg-idx]').forEach(tr=>{
        const open=()=>{
          const entry=visible[Number(tr.dataset.jgIdx)];
          if(entry)openCampPlayerGamesDialog(entry,mode,selectedCampObj,seasonLabel);
        };
        tr.onclick=open;
        tr.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();open()}};
      });
      ensureImagesLoaded('jogadores',visible.map(e=>e.player.id));
    };
  }

  filterBar.querySelectorAll('[data-jg-period]').forEach(btn=>{
    btn.onclick=()=>{
      const next=btn.dataset.jgPeriod==='year'?'year':'season';
      if(jogadoresFilter.periodMode===next)return;
      jogadoresFilter.periodMode=next;
      render();
    };
  });
  filterBar.querySelector('#jg-season')?.addEventListener('change',e=>{jogadoresFilter.season=e.target.value;render()});
  filterBar.querySelector('#jg-year')?.addEventListener('change',e=>{jogadoresFilter.year=e.target.value;render()});
  bindCombo(filterBar,'jg_camp',campItems,v=>{jogadoresFilter.camp=v;if(v&&!matchClubOptions(v).some(c=>c.id===jogadoresFilter.club))jogadoresFilter.club='';render()},true);
  bindLiveFilterCombo(filterBar,'jg_play_country',playCountryItems,{allLabel:'Todos',onInput:v=>{jogadoresFilter.playCountry=v;renderContent()}});
  bindCombo(filterBar,'jg_club',clubOpts,v=>{jogadoresFilter.club=v;render()},true);
  bindLiveFilterCombo(filterBar,'jg_nationality',nationalityItems,{allLabel:'Todas',onInput:v=>{jogadoresFilter.nationality=v;renderContent()}});
  filterBar.querySelector('#jg-pos').onchange=e=>{jogadoresFilter.pos=e.target.value;renderContent()};
  filterBar.querySelector('#jg-query').addEventListener('input',e=>{jogadoresFilter.query=e.target.value;renderContent()});
  filterBar.querySelector('#jg-clear').onclick=()=>{jogadoresFilter={periodMode:'season',season:'current',year:'current',camp:'',playCountry:'',club:'',nationality:'',pos:'',query:''};render()};

  renderContent();
}
const metricNames={jogos:'Jogos',media:'Média público',total:'Público total',max:'Maior público',min:'Menor público',ocup:'Média tx. ocupação'};
const campMetricNames={media:'Média de público',total:'Público total',ocup:'Taxa de ocupação média',max:'Maior público',min:'Menor público'};
function stats(js){
  if(!js.length)return {jogos:0,attCount:0,media:null,total:0,max:null,min:null,ocup:null,ocupCount:0,maxJ:null,minJ:null};
  const attGames=js.filter(j=>j.publico!=null&&Number.isFinite(Number(j.publico)));
  const total=attGames.reduce((s,j)=>s+Number(j.publico),0);
  const max=attGames.length?attGames.reduce((a,b)=>Number(a.publico)>=Number(b.publico)?a:b):null;
  const min=attGames.length?attGames.reduce((a,b)=>Number(a.publico)<=Number(b.publico)?a:b):null;
  const ocupGames=js.filter(j=>!isClosedGatesGame(j)&&j.ocupacao!=null&&Number.isFinite(Number(j.ocupacao)));
  const ocup=ocupGames.length?ocupGames.reduce((s,j)=>s+Number(j.ocupacao),0)/ocupGames.length:null;
  return {jogos:js.length,attCount:attGames.length,media:attGames.length?total/attGames.length:null,total,max:max?Number(max.publico):null,min:min?Number(min.publico):null,ocup,ocupCount:ocupGames.length,maxJ:max,minJ:min};
}
function describe(j){return j?`${gameClubName(j,'casa')} ${j.gols_casa} x ${j.gols_fora} ${gameClubName(j,'fora')} · ${date(j.data)} · ${name('campeonatos',j.campeonato_id)}`:''}
function shortMatch(j){return j?`${gameClubName(j,'casa')} ${j.gols_casa}x${j.gols_fora} ${gameClubName(j,'fora')}`:''}
function statCells(s){return [fmt(s.jogos),s.attCount?fmt(s.media):'—',s.attCount?fmt(s.total):'—',s.attCount?`<span title="${esc(describe(s.maxJ))}">${fmt(s.max)}</span>`:'—',s.attCount?`<span title="${esc(describe(s.minJ))}">${fmt(s.min)}</span>`:'—',s.ocupCount?pct(s.ocup):'—']}
function group(js,key){let m=new Map();for(const j of js){const k=key(j);if(!m.has(k))m.set(k,[]);m.get(k).push(j)}return m}
function sortTableRows(rows,columns,sort){
  const firstSortable=columns.find(c=>c.sortable!==false)||columns[0];
  const col=columns.find(c=>c.key===sort.key&&c.sortable!==false)||firstSortable,dir=sort.dir==='asc'?1:-1,fallbackKey=firstSortable.key;
  return rows.slice().sort((a,b)=>{
    const av=a.values[col.key],bv=b.values[col.key];
    const aEmpty=av==null||av==='',bEmpty=bv==null||bv==='';
    if(aEmpty!==bEmpty)return aEmpty?1:-1;
    const diff=col.type==='string'?String(av??'').localeCompare(String(bv??''),'pt-BR',{numeric:true}):Number(av??0)-Number(bv??0);
    if(diff!==0)return diff*dir;
    // Desempate pela classificação original (pontos, vitórias, saldo, gols), quando a linha informa rank.
    if(a.rank!==b.rank)return (a.rank-b.rank)*(col.key==='p'?-dir:1);
    return String(a.values[fallbackKey]??'').localeCompare(String(b.values[fallbackKey]??''),'pt-BR',{numeric:true});
  });
}
function sortableTable({id='',columns,rows,sort,onSort,pagination=null}){
  const sorted=sortTableRows(rows,columns,sort);
  let visible=sorted,pageInfo=null;
  if(pagination){
    pageInfo=pageWindow(sorted.length,pagination.currentPage??pagination.page??1,pagination.pageSize);
    visible=sorted.slice(pageInfo.start,pageInfo.end);
  }
  const headHtml=columns.map(col=>{
    const cls=col.className?` ${col.className}`:'';
    if(col.sortable===false)return `<th${cls?` class="${esc(col.className)}"`:''}>${col.headerHtml??esc(col.label)}</th>`;
    const active=sort.key===col.key;
    const ariaSort=active?(sort.dir==='asc'?'ascending':'descending'):'none';
    const icon=active?(sort.dir==='asc'?'▲':'▼'):'⇅';
    return `<th class="sort${active?' sort-active':''}${cls}" aria-sort="${ariaSort}"><button type="button" class="sort-btn" data-sort="${esc(col.key)}">${esc(col.label)}<span class="sort-icon" aria-hidden="true">${icon}</span></button></th>`;
  }).join('');
  const bodyHtml=visible.map(row=>`<tr${row.className?` class="${esc(row.className)}"`:''}>${row.cells.map((x,i)=>{const colCls=columns[i]?.className;return `<td${colCls?` class="${esc(colCls)}"`:''}>${x}</td>`}).join('')}</tr>`).join('');
  const p=panel(`<div class="scroll"><table><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>${visible.length?'':'<div class="empty">Nenhum registro encontrado.</div>'}</div>`);
  if(id)p.id=id;
  p.querySelectorAll('[data-sort]').forEach(btn=>{
    btn.onclick=()=>{
      const key=btn.dataset.sort,col=columns.find(c=>c.key===key);
      const nextDir=sort.key===key?(sort.dir==='asc'?'desc':'asc'):(col?.defaultDir||'desc');
      onSort({key,dir:nextDir});
    };
  });
  if(pagination&&pageInfo){
    const {pages,current,start,end}=pageInfo;
    const nav=document.createElement('div');nav.className='pagination';nav.setAttribute('role','navigation');nav.setAttribute('aria-label',pagination.ariaLabel||'Paginação');
    nav.innerHTML=`<span class="pagination-summary" role="status">Mostrando ${fmt(sorted.length?start+1:0)}–${fmt(end)} de ${fmt(sorted.length)} ${esc(pagination.itemLabel)}</span><div class="pagination-controls"><button type="button" class="secondary" data-step="first" ${current===1?'disabled':''} aria-label="Primeira página">Primeira</button><button type="button" class="secondary" data-step="prev" ${current===1?'disabled':''}>Anterior</button><span class="page-indicator">Página ${fmt(current)} de ${fmt(pages)}</span><button type="button" class="secondary" data-step="next" ${current===pages?'disabled':''}>Próxima</button><button type="button" class="secondary" data-step="last" ${current===pages?'disabled':''} aria-label="Última página">Última</button></div>`;
    nav.querySelectorAll('button').forEach(b=>b.onclick=()=>pagination.onPageChange(({first:1,prev:current-1,next:current+1,last:pages})[b.dataset.step]));
    p.append(nav);
  }
  return {panel:p,sorted,pageInfo};
}
function chart(points,title,metric,opts={}){
  const labelName=opts.metricLabel||campMetricNames[metric]||metricNames[metric]||'';
  const emptyText=opts.emptyText||'Cadastre partidas para visualizar a evolução.';
  const p=panel(`<h2>${esc(title)}</h2><p>${esc(labelName)} · passe o mouse sobre os pontos para consultar valores.</p><div class="scroll chart-wrap"></div>`);
  if(!points.length){p.querySelector('.chart-wrap').innerHTML=`<div class="empty">${esc(emptyText)}</div>`;return p}
  const gap=opts.pointGap||68,maxLabelLen=opts.maxLabelLen||15;
  const W=Math.max(680,points.length*gap+110),H=280,pad=70,top=28,bottom=52;
  const max=Math.max(1,...points.map(x=>x.value))*1.12;
  const xx=i=>pad+(points.length===1?(W-pad-30)/2:i*(W-pad-30)/(points.length-1));
  const yy=v=>H-bottom-v*(H-bottom-top)/max;
  const fmtVal=v=>metric==='ocup'?pct(v):fmt(v);
  const showValues=Boolean(opts.showValues&&points.length<=12);
  let svg=`<svg class="chart" viewBox="0 0 ${W} ${H}" style="min-width:${Math.min(W,1400)}px" role="img" aria-label="${esc(title)}">`;
  for(let i=0;i<=4;i++){
    const y=yy(max*i/4);
    svg+=`<line x1="${pad}" y1="${y}" x2="${W-30}" y2="${y}"/><text x="${pad-8}" y="${y+4}" text-anchor="end">${fmtVal(max*i/4)}</text>`;
  }
  svg+=`<polyline points="${points.map((pt,i)=>`${xx(i)},${yy(pt.value)}`).join(' ')}"/>`;
  points.forEach((pt,i)=>{
    const cx=xx(i),cy=yy(pt.value),tip=`${pt.label}: ${fmtVal(pt.value)}${pt.detail?'\n'+pt.detail:''}`;
    const shortLabel=pt.label.length>maxLabelLen?pt.label.slice(0,maxLabelLen-2)+'…':pt.label;
    svg+=`<circle cx="${cx}" cy="${cy}" r="5"><title>${esc(tip)}</title></circle>`;
    if(showValues)svg+=`<text class="chart-value" x="${cx}" y="${cy-10}" text-anchor="middle">${esc(fmtVal(pt.value))}</text>`;
    svg+=`<text x="${cx}" y="${H-18}" text-anchor="middle"><title>${esc(pt.label)}</title>${esc(shortLabel)}</text>`;
  });
  p.querySelector('.chart-wrap').innerHTML=svg+'</svg>';
  return p;
}
function campYearsFor(campId){return [...new Set(realizedGames().filter(j=>j.campeonato_id===campId).map(j=>j.data.slice(0,4)))].sort().reverse()}
function resolveRoundCamp(){
  if(roundCamp&&get('campeonatos',roundCamp))return roundCamp;
  const allCamps=options('campeonatos');
  if(!allCamps.length)return '';
  const campsWithGames=new Set(realizedGames().map(j=>j.campeonato_id));
  return (allCamps.find(c=>campsWithGames.has(c.id))||allCamps[0]).id;
}
function analise(){
  content.innerHTML='';
  tabs([['clubes','Clube'],['campeonatos','Campeonato'],['rodadas','Rodada a Rodada']],audience,v=>{
    audience=v;
    clubPage=1;
    if(v==='campeonatos'){
      filter.club='';
      if(!campMetricNames[filter.metric])filter.metric='media';
    }
    if(v==='rodadas'){
      if(filter.camp&&get('campeonatos',filter.camp))roundCamp=filter.camp;
      roundCamp=resolveRoundCamp();
      if(filter.club&&!matchClubOptions(roundCamp).some(x=>x.id===filter.club))filter.club='';
      if(filter.year&&!campYearsFor(roundCamp).includes(filter.year))filter.year='';
    }
    render();
  });

  if(audience==='clubes'){
    filters({club:true,metric:true,metricOptions:metricNames});
    let js=filtered();
    if(filter.club)js=js.filter(j=>j.casa_id===filter.club);
    const s=stats(js);
    metrics([['Jogos',fmt(s.jogos)],['Média público',s.attCount?fmt(s.media):'—'],['Público total',fmt(s.total)],['Média ocupação',s.ocupCount?pct(s.ocup):'—']]);
    const clubCols=[
      {key:'nome',label:'Clube',type:'string',defaultDir:'asc'},
      {key:'jogos',label:'Jogos',type:'number',defaultDir:'desc'},
      {key:'media',label:'Média público',type:'number',defaultDir:'desc'},
      {key:'total',label:'Público total',type:'number',defaultDir:'desc'},
      {key:'max',label:'Maior público',type:'number',defaultDir:'desc'},
      {key:'min',label:'Menor público',type:'number',defaultDir:'desc'},
      {key:'ocup',label:'Média tx. ocupação',type:'number',defaultDir:'desc'}
    ];
    const clubRows=[...group(js.filter(j=>j.casa_id),j=>j.casa_id)].map(([id,arr])=>{
      const st=stats(arr),clubName=name('clubes',id);
      return {
        values:{nome:clubName,jogos:st.jogos,media:st.media,total:st.total,max:st.max,min:st.min,ocup:st.ocup},
        cells:[img(get('clubes',id))+esc(clubName),...statCells(st)]
      };
    });
    const renderClubTable=()=>{
      const prev=content.querySelector('#club-table');
      const {panel:p,pageInfo}=sortableTable({
        id:'club-table',
        columns:clubCols,
        rows:clubRows,
        sort:clubSort,
        onSort:next=>{clubSort=next;clubPage=1;renderClubTable()},
        pagination:{pageSize:CLUB_PAGE_SIZE,currentPage:clubPage,itemLabel:'clubes',ariaLabel:'Paginação de clubes',onPageChange:next=>{clubPage=next;renderClubTable()}}
      });
      clubPage=pageInfo.current;
      if(prev)prev.replaceWith(p);
    };
    renderClubTable();
    const points=[...group(js,j=>j.data.slice(0,7))].sort(([a],[b])=>a.localeCompare(b)).map(([label,arr])=>({label:label.slice(5)+'/'+label.slice(0,4),value:stats(arr)[filter.metric]})).filter(pt=>pt.value!=null);
    chart(points,'Evolução mensal dos mandantes',filter.metric);
    return;
  }

  if(audience==='campeonatos'){
    if(!campMetricNames[filter.metric])filter.metric='media';
    filters({club:false,metric:true,metricOptions:campMetricNames});
    const js=filtered(),s=stats(js);
    metrics([['Jogos',fmt(s.jogos)],['Média de público',s.attCount?fmt(s.media):'—'],['Público total',fmt(s.total)],['Taxa de ocupação média',s.ocupCount?pct(s.ocup):'—']]);
    const campCols=[
      {key:'nome',label:'Campeonato',type:'string',defaultDir:'asc'},
      {key:'media',label:'Média de público',type:'number',defaultDir:'desc'},
      {key:'total',label:'Público total',type:'number',defaultDir:'desc'},
      {key:'ocup',label:'Taxa de ocupação média',type:'number',defaultDir:'desc'},
      {key:'max',label:'Maior público',type:'number',defaultDir:'desc'},
      {key:'min',label:'Menor público',type:'number',defaultDir:'desc'}
    ];
    const campRows=[...group(js,j=>j.campeonato_id)].map(([id,arr])=>{
      const st=stats(arr),campName=name('campeonatos',id);
      return {
        id,
        s:st,
        values:{nome:campName,media:st.media,total:st.total,ocup:st.ocup,max:st.max,min:st.min},
        cells:[
          img(get('campeonatos',id))+esc(campName),
          st.attCount?fmt(st.media):'—',
          st.attCount?fmt(st.total):'—',
          st.ocupCount?pct(st.ocup):'—',
          st.attCount?`<span title="${esc(describe(st.maxJ))}">${fmt(st.max)}</span>`:'—',
          st.attCount?`<span title="${esc(describe(st.minJ))}">${fmt(st.min)}</span>`:'—'
        ]
      };
    });
    const renderCampComparison=()=>{
      const prevTable=content.querySelector('#camp-table'),prevChart=content.querySelector('#camp-chart');
      const {panel:tp,sorted}=sortableTable({
        id:'camp-table',
        columns:campCols,
        rows:campRows,
        sort:campSort,
        onSort:next=>{campSort=next;renderCampComparison()}
      });
      if(prevTable)prevTable.replaceWith(tp);
      const metric=filter.metric;
      const points=sorted.map(row=>({
        label:row.values.nome,
        value:row.s[metric],
        detail:metric==='max'?describe(row.s.maxJ):metric==='min'?describe(row.s.minJ):''
      })).filter(pt=>pt.value!=null);
      const cp=chart(points,'Comparação entre campeonatos',metric,{
        metricLabel:campMetricNames[metric],
        pointGap:112,
        maxLabelLen:18,
        showValues:true,
        emptyText:'Cadastre partidas para comparar os campeonatos.'
      });
      cp.id='camp-chart';
      if(prevChart)prevChart.replaceWith(cp);
    };
    renderCampComparison();
    return;
  }

  roundCamp=resolveRoundCamp();
  if(!roundCamp){
    panel('<div class="empty">Cadastre um campeonato para visualizar a evolução rodada a rodada.</div>');
    return;
  }
  const years=campYearsFor(roundCamp);
  if(filter.year&&!years.includes(filter.year))filter.year='';
  if(filter.club&&!matchClubOptions(roundCamp).some(x=>x.id===filter.club))filter.club='';
  filters({
    club:true,
    metric:false,
    campRequired:true,
    campValue:roundCamp,
    yearsList:years,
    onCampChange:v=>{
      roundCamp=v;
      if(filter.year&&!campYearsFor(v).includes(filter.year))filter.year='';
      if(filter.club&&!matchClubOptions(v).some(x=>x.id===filter.club))filter.club='';
      render();
    },
    onClear:()=>{filter.year='';filter.club='';render()}
  });
  const js=realizedGames().filter(j=>j.campeonato_id===roundCamp&&(!filter.year||j.data.startsWith(filter.year))&&(!filter.club||j.casa_id===filter.club));
  const campObj=get('campeonatos',roundCamp),clubObj=filter.club?get('clubes',filter.club):null;
  const ctx=document.createElement('div');
  ctx.className='context-bar';
  ctx.innerHTML=`<span class="context-badge">${img(campObj)}${esc(campObj?.nome||'—')}</span><span>${clubObj?`Filtrando mandante: <strong>${esc(clubObj.nome)}</strong>`:'Todos os clubes do campeonato'}${filter.year?` · Ano: <strong>${esc(filter.year)}</strong>`:''}</span>`;
  content.append(ctx);
  const seasonHint=js.length?gameSeason(js.reduce((a,b)=>a.data>=b.data?a:b)):(filter.year||'');
  const roundData=[...group(js,j=>j.rodada.trim())].map(([rodada,arr])=>({rodada,s:stats(arr)})).sort((a,b)=>compareRoundsForCamp(a.rodada,b.rodada,roundCamp,seasonHint));
  const s=stats(js);
  metrics([
    ['Jogos',fmt(s.jogos),{sub:`${fmt(roundData.length)} ${roundData.length===1?'rodada':'rodadas'}`}],
    ['Média de público',s.attCount?fmt(s.media):'—'],
    ['Público total',fmt(s.total)],
    ['Taxa de ocupação média',s.ocupCount?pct(s.ocup):'—'],
    ['Maior público',s.attCount?fmt(s.max):'—',s.attCount?{sub:shortMatch(s.maxJ),title:describe(s.maxJ)}:null],
    ['Menor público',s.attCount?fmt(s.min):'—',s.attCount?{sub:shortMatch(s.minJ),title:describe(s.minJ)}:null]
  ]);
  const roundCharts=[
    ['media','Média de público por rodada'],
    ['total','Público total por rodada'],
    ['ocup','Taxa de ocupação média por rodada'],
    ['max','Maior público por rodada'],
    ['min','Menor público por rodada']
  ];
  for(const [metricKey,chartTitle] of roundCharts){
    const pts=roundData.map(({rodada,s:st})=>({
      label:rodada,
      value:st[metricKey],
      detail:metricKey==='max'?describe(st.maxJ):metricKey==='min'?describe(st.minJ):''
    })).filter(pt=>pt.value!=null);
    chart(pts,chartTitle,metricKey,{
      metricLabel:campMetricNames[metricKey],
      emptyText:'Nenhuma partida encontrada para os filtros selecionados.'
    });
  }
  const roundCols=[
    {key:'rodada',label:'Rodada',type:'string',defaultDir:'asc'},
    {key:'jogos',label:'Jogos',type:'number',defaultDir:'desc'},
    {key:'media',label:'Média de público',type:'number',defaultDir:'desc'},
    {key:'total',label:'Público total',type:'number',defaultDir:'desc'},
    {key:'ocup',label:'Taxa de ocupação média',type:'number',defaultDir:'desc'},
    {key:'max',label:'Maior público',type:'number',defaultDir:'desc'},
    {key:'min',label:'Menor público',type:'number',defaultDir:'desc'}
  ];
  const roundRows=roundData.map(({rodada,s:st})=>({
    values:{rodada,jogos:st.jogos,media:st.media,total:st.total,ocup:st.ocup,max:st.max,min:st.min},
    cells:[
      esc(rodada),
      fmt(st.jogos),
      st.attCount?fmt(st.media):'—',
      st.attCount?fmt(st.total):'—',
      st.ocupCount?pct(st.ocup):'—',
      st.attCount?`<span title="${esc(describe(st.maxJ))}">${fmt(st.max)}</span>`:'—',
      st.attCount?`<span title="${esc(describe(st.minJ))}">${fmt(st.min)}</span>`:'—'
    ]
  }));
  const renderRoundTable=()=>{
    const prev=content.querySelector('#round-table');
    const {panel:p}=sortableTable({
      id:'round-table',
      columns:roundCols,
      rows:roundRows,
      sort:roundSort,
      onSort:next=>{roundSort=next;renderRoundTable()}
    });
    if(prev)prev.replaceWith(p);
  };
  renderRoundTable();
}
function performance(js,mode){const m=new Map();function add(id,gf,ga){let s=m.get(id)||{id,j:0,p:0,v:0,e:0,d:0,gf:0,ga:0,cs:0,cg:0};s.j++;s.gf+=gf;s.ga+=ga;s.cs+=Number(ga===0);s.cg+=Number(gf===0);if(gf>ga){s.v++;s.p+=3}else if(gf===ga){s.e++;s.p++}else s.d++;m.set(id,s)}for(const j of js){if(mode!=='visitante'&&j.casa_id)add(j.casa_id,j.gols_casa,j.gols_fora);if(mode!=='mandante'&&j.fora_id)add(j.fora_id,j.gols_fora,j.gols_casa)}return [...m.values()].sort((a,b)=>b.p-a.p||b.v-a.v||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||name('clubes',a.id).localeCompare(name('clubes',b.id)))}
const perfCols=[['clube','Clube','string'],['pais','País','string'],['p','Pontos'],['v','Vitórias'],['e','Empates'],['d','Derrotas'],['gf','Gols marcados'],['ga','Gols sofridos'],['sg','Saldo'],['aprov','Aproveitamento'],['mgm','MGM'],['mgs','MGS'],['cs','Clean sheets'],['cg','Clean goals']].map(([key,label,type='number'])=>({key,label,type,defaultDir:type==='string'?'asc':'desc'}));
function desempenho(){
  content.innerHTML='';
  tabs([['geral','Geral'],['mandante','Mandante'],['visitante','Visitante']],perf,v=>{perf=v;render()});
  filters();
  const rows=performance(filtered(),perf).map((s,rank)=>{
    const club=get('clubes',s.id),clube=name('clubes',s.id),pais=club?.pais,sg=s.gf-s.ga,aprov=s.p/(3*s.j)*100,mgm=s.gf/s.j,mgs=s.ga/s.j;
    return {rank,values:{clube,pais,p:s.p,v:s.v,e:s.e,d:s.d,gf:s.gf,ga:s.ga,sg,aprov,mgm,mgs,cs:s.cs,cg:s.cg},cells:[img(club)+esc(clube),esc(pais),fmt(s.p),fmt(s.v),fmt(s.e),fmt(s.d),fmt(s.gf),fmt(s.ga),fmt(sg),pct(aprov),fmt(mgm,2),fmt(mgs,2),fmt(s.cs),fmt(s.cg)]};
  });
  const renderPerfTable=()=>{
    const prev=content.querySelector('#perf-table');
    const scrollLeft=prev?.querySelector('.scroll').scrollLeft||0;
    const {panel:tp}=sortableTable({id:'perf-table',columns:perfCols,rows,sort:perfSort,onSort:next=>{perfSort=next;renderPerfTable()}});
    if(prev){prev.replaceWith(tp);tp.querySelector('.scroll').scrollLeft=scrollLeft}
  };
  renderPerfTable();
}
function home(){content.innerHTML='';const active=realizedGames();let s=stats(active);metrics([['Partidas',fmt(s.jogos)],['Clubes',fmt(data.clubes.length)],['Campeonatos',fmt(data.campeonatos.length)],['Estádios',fmt(data.estadios.length)],['Público total',fmt(s.total)],['Média ocupação',s.ocupCount?pct(s.ocup):'—']]);const p=panel('<h2>Seu espaço de análise</h2><p>Cadastre campeonatos, clubes e estádios antes de registrar partidas. Os indicadores são calculados apenas com seus registros reais.</p><div class="actions"><button data-go="cadastros">Cadastrar dados</button><button class="secondary" data-go="jogos">Registrar partida</button></div>');p.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go));let points=[...group(active,j=>j.data.slice(0,7))].sort(([a],[b])=>a.localeCompare(b)).map(([label,arr])=>({label:label.slice(5)+'/'+label.slice(0,4),value:stats(arr).media})).filter(pt=>pt.value!=null);chart(points,'Evolução mensal do público','media')}
