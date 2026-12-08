/* CubeSolver core: geometry -> cubie model -> two-phase search.
   Self-written for this project; no third-party solver code. */
'use strict';

/* ---------- geometry ---------- */
const CORNER_POS = [[1,1,1],[-1,1,1],[-1,1,-1],[1,1,-1],[1,-1,1],[-1,-1,1],[-1,-1,-1],[1,-1,-1]];
const EDGE_POS = [[1,1,0],[0,1,1],[-1,1,0],[0,1,-1],[1,-1,0],[0,-1,1],[-1,-1,0],[0,-1,-1],
                  [1,0,1],[-1,0,1],[-1,0,-1],[1,0,-1]];
const FACE_NORMALS = [[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
const FACE_CHARS = 'URFDLB';
const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eqv = (a,b)=>a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2];
const faceOfDir = d => d[1]===1?0:d[0]===1?1:d[2]===1?2:d[1]===-1?3:d[0]===-1?4:5;
const dirChar = d => FACE_CHARS[faceOfDir(d)];

function cornerFrame(p){ /* right-handed [U/D dir, a, b] with a x b = dy */
  const dy=[0,p[1],0], o=[[p[0],0,0],[0,0,p[2]]];
  for (let i=0;i<2;i++) if (eqv(cross(o[i],o[1-i]),dy)) return [dy,o[i],o[1-i]];
  throw new Error('frame');
}
function edgeFrame(p){
  const ref = p[1]!==0 ? [0,p[1],0] : [0,0,p[2]];
  const oth = p[1]!==0 ? (p[0]!==0?[p[0],0,0]:[0,0,p[2]]) : [p[0],0,0];
  return [ref,oth];
}
function faceletIndexAt(pos,dir){
  const f=faceOfDir(dir), x=pos[0], y=pos[1], z=pos[2];
  const row = f===0?z+1 : f===3?1-z : 1-y;
  const col = f===0||f===2||f===3 ? x+1 : f===1?1-z : f===4?z+1 : 1-x;
  return f*9+row*3+col;
}
const FACELET_POS=[], FACELET_DIR=[];
for (let f=0;f<6;f++) for (let r=0;r<3;r++) for (let c=0;c<3;c++){
  const p = f===0?[c-1,1,r-1] : f===1?[1,1-r,1-c] : f===2?[c-1,1-r,1] :
            f===3?[c-1,-1,1-r] : f===4?[-1,1-r,c-1] : [1-c,1-r,-1];
  FACELET_POS.push(p); FACELET_DIR.push(FACE_NORMALS[f]);
}
const CORNER_FACELETS = CORNER_POS.map(p=>cornerFrame(p).map(d=>faceletIndexAt(p,d)));
const EDGE_FACELETS = EDGE_POS.map(p=>edgeFrame(p).map(d=>faceletIndexAt(p,d)));
const homeColors = p => (p[0]===1?'R':p[0]===-1?'L':'')+(p[1]===1?'U':p[1]===-1?'D':'')+(p[2]===1?'F':p[2]===-1?'B':'');
const CORNER_HOME = CORNER_POS.map(p=>homeColors(p).split('').sort().join(''));
const EDGE_HOME = EDGE_POS.map(p=>homeColors(p).split('').sort().join(''));
const CORNER_REF = CORNER_POS.map(p=>p[1]>0?'U':'D');
const EDGE_REF = EDGE_POS.map(p=>p[1]>0?'U':p[1]<0?'D':p[2]>0?'F':'B');
const CORNER_COLORS = CORNER_POS.map(p=>cornerFrame(p).map(dirChar));
const EDGE_COLORS = EDGE_POS.map(p=>edgeFrame(p).map(dirChar));

/* ---------- moves ---------- */
const MOVE_DEF = [[1,1,-1],[0,1,-1],[2,1,-1],[1,-1,1],[0,-1,1],[2,-1,1]]; /* U R F D L B */
function rotVec(v,axis,q){
  q=((q%4)+4)%4; const c=[1,0,-1,0][q], s=[0,1,0,-1][q]; let x=v[0],y=v[1],z=v[2],t;
  if (axis===0){ t=y*c-z*s; z=y*s+z*c; y=t; }
  else if (axis===1){ t=x*c+z*s; z=-x*s+z*c; x=t; }
  else { t=x*c-y*s; y=x*s+y*c; x=t; }
  return [x,y,z];
}
const MOVE_PERM=[], MOVE_NAME=[];
for (let f=0;f<6;f++) for (let p=1;p<=3;p++){
  const [axis,layer,q]=MOVE_DEF[f], perm=new Int8Array(54);
  for (let k=0;k<54;k++){
    let pos=FACELET_POS[k], dir=FACELET_DIR[k];
    if (pos[axis]===layer) for (let t=0;t<p;t++){ pos=rotVec(pos,axis,q); dir=rotVec(dir,axis,q); }
    perm[faceletIndexAt(pos,dir)]=k;
  }
  MOVE_PERM.push(perm);
  MOVE_NAME.push(FACE_CHARS[f]+(p===1?'':p===2?'2':"'"));
}
const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB'.split('');
const applyFaceletMove = (s,m)=>{ const p=MOVE_PERM[m], o=new Array(54); for (let k=0;k<54;k++) o[k]=s[p[k]]; return o; };

/* ---------- cubie model ---------- */
function decode(f){
  const cp=new Int8Array(8), co=new Int8Array(8), ep=new Int8Array(12), eo=new Int8Array(12);
  for (let j=0;j<8;j++){
    const cols=CORNER_FACELETS[j].map(x=>f[x]).sort().join('');
    const c=CORNER_HOME.indexOf(cols);
    if (c<0) throw new Error('invalid corner at position '+j);
    cp[j]=c; co[j]=CORNER_FACELETS[j].map(x=>f[x]).indexOf(CORNER_REF[c]);
  }
  for (let j=0;j<12;j++){
    const cols=EDGE_FACELETS[j].map(x=>f[x]).sort().join('');
    const c=EDGE_HOME.indexOf(cols);
    if (c<0) throw new Error('invalid edge at position '+j);
    ep[j]=c; eo[j]=EDGE_FACELETS[j].map(x=>f[x]).indexOf(EDGE_REF[c])===0?0:1;
  }
  return {cp,co,ep,eo};
}
function encode(s){
  const f=SOLVED.slice();
  for (let j=0;j<8;j++){ const cols=CORNER_COLORS[s.cp[j]], o=s.co[j], d=CORNER_FACELETS[j];
    for (let k=0;k<3;k++) f[d[(k+o)%3]]=cols[k]; }
  for (let j=0;j<12;j++){ const c=EDGE_COLORS[s.ep[j]], o=s.eo[j], d=EDGE_FACELETS[j];
    f[d[0]]=c[o]; f[d[1]]=c[1-o]; }
  return f;
}
function validate(s){
  const seen=new Int8Array(12); let t=0,par=0;
  for (let j=0;j<8;j++){ if(seen[s.cp[j]]) return 'duplicate corner piece'; seen[s.cp[j]]=1; t+=s.co[j]; }
  if (t%3) return 'twisted corner';
  seen.fill(0); t=0;
  for (let j=0;j<12;j++){ if(seen[s.ep[j]]) return 'duplicate edge piece'; seen[s.ep[j]]=1; t+=s.eo[j]; }
  if (t%2) return 'flipped edge';
  for (let j=0;j<8;j++) for (let k=j+1;k<8;k++) if (s.cp[j]>s.cp[k]) par++;
  for (let j=0;j<12;j++) for (let k=j+1;k<12;k++) if (s.ep[j]>s.ep[k]) par++;
  return par%2 ? 'odd permutation parity' : null;
}
const MOVE_CUBIE = MOVE_PERM.map((_,m)=>decode(applyFaceletMove(SOLVED,m)));
function applyCubieMove(s,m){
  const d=MOVE_CUBIE[m], cp=new Int8Array(8), co=new Int8Array(8), ep=new Int8Array(12), eo=new Int8Array(12);
  for (let j=0;j<8;j++){ cp[j]=s.cp[d.cp[j]]; co[j]=(s.co[d.cp[j]]+d.co[j])%3; }
  for (let j=0;j<12;j++){ ep[j]=s.ep[d.ep[j]]; eo[j]=(s.eo[d.ep[j]]+d.eo[j])%2; }
  return {cp,co,ep,eo};
}
module.exports = {CORNER_POS,EDGE_POS,FACE_NORMALS,FACE_CHARS,MOVE_PERM,MOVE_NAME,MOVE_CUBIE,SOLVED,
  applyFaceletMove,applyCubieMove,decode,encode,validate,faceletIndexAt,rotVec,
  CORNER_FACELETS,EDGE_FACELETS};

/* ---------- coordinates ---------- */
const BINOM=[]; for (let n=0;n<=12;n++){ BINOM[n]=[1]; for (let k=1;k<=n;k++) BINOM[n][k]=BINOM[n-1][k-1]+BINOM[n-1][k]; BINOM[n][n+1]=0; }
const encTwist = co => { let t=0; for (let i=0;i<7;i++) t=t*3+co[i]; return t; };
function decTwist(t,co){ let s=0; for (let i=6;i>=0;i--){ co[i]=t%3; t=(t/3)|0; s+=co[i]; } co[7]=(3-s%3)%3; }
const encFlip = eo => { let f=0; for (let i=0;i<11;i++) f|=eo[i]<<i; return f; };
function decFlip(f,eo){ let s=0; for (let i=0;i<11;i++){ eo[i]=(f>>i)&1; s+=eo[i]; } eo[11]=s%2; }
function encSlice(ep){ let idx=0,k=0; for (let j=0;j<12;j++) if (ep[j]>=8){ idx+=BINOM[j][k+1]; k++; } return idx; }
function decSlice(idx,ep){
  let k=4;
  for (let j=11;j>=0;j--){
    if (k>0 && BINOM[j][k]<=idx){ idx-=BINOM[j][k]; k--; ep[j]=1; } else ep[j]=0;
  }
}
function rankPerm(p,n,off){ /* Lehmer rank of p[0..n-1] with values off..off+n-1 */
  let r=0;
  for (let i=0;i<n;i++){ let c=0; for (let j=i+1;j<n;j++) if (p[j]<p[i]) c++; r+=c*FACT[n-1-i]; }
  return r;
}
const FACT=[1,1,2,6,24,120,720,5040,40320];
function unrankPerm(r,n,off,out){
  const a=[]; for (let i=0;i<n;i++) a.push(i);
  for (let i=0;i<n;i++){ const f=FACT[n-1-i], q=(r/f)|0; r-=q*f; out[i]=a.splice(q,1)[0]+off; }
}
const encCorner = cp => rankPerm(cp,8,0);
const encUd = ep => rankPerm(ep,8,0);
const encSe = ep => rankPerm(ep.subarray(8,12),4,8);

const P2=[0,1,2,9,10,11,4,13,7,16];            /* U U2 U' D D2 D' R2 L2 F2 B2 */
const NT=2187, NF=2048, NS=495, NC=40320, NSE=24;
let T=null;

function buildTables(){
  const t0=Date.now();
  const co=new Int8Array(8), eo=new Int8Array(12), ep=new Int8Array(12), cp=new Int8Array(8);
  const twistMove=new Uint16Array(NT*18), flipMove=new Uint16Array(NF*18), sliceMove=new Uint16Array(NS*18);
  const cpMove=new Uint16Array(NC*10), udMove=new Uint16Array(NC*10), seMove=new Uint8Array(NSE*10);
  const st={cp,co,ep,eo};
  const tc=new Int8Array(8), tf=new Int8Array(12);
  for (let v=0;v<NT;v++){
    decTwist(v,co);
    for (let m=0;m<18;m++){ const d=MOVE_CUBIE[m]; for (let j=0;j<8;j++) tc[j]=(co[d.cp[j]]+d.co[j])%3; twistMove[v*18+m]=encTwist(tc); }
  }
  for (let v=0;v<NF;v++){
    decFlip(v,eo);
    for (let m=0;m<18;m++){ const d=MOVE_CUBIE[m]; for (let j=0;j<12;j++) tf[j]=(eo[d.ep[j]]+d.eo[j])%2; flipMove[v*18+m]=encFlip(tf); }
  }
  for (let v=0;v<NS;v++){
    decSlice(v,ep); let c=0,d2=0;
    for (let j=0;j<12;j++) ep[j]=ep[j]?8+(c++):d2++;
    for (let m=0;m<18;m++){ const d=MOVE_CUBIE[m]; for (let j=0;j<12;j++) eo[j]=ep[d.ep[j]]; sliceMove[v*18+m]=encSlice(eo); }
  }
  for (let v=0;v<NC;v++){
    unrankPerm(v,8,0,cp);
    for (let k=0;k<10;k++){ const d=MOVE_CUBIE[P2[k]]; for (let j=0;j<8;j++) co[j]=cp[d.cp[j]]; cpMove[v*10+k]=encCorner(co); }
    unrankPerm(v,8,0,ep);
    for (let k=0;k<10;k++){ const d=MOVE_CUBIE[P2[k]]; for (let j=0;j<8;j++) eo[j]=ep[d.ep[j]]; udMove[v*10+k]=encUd(eo); }
  }
  for (let v=0;v<NSE;v++){
    const sp=new Int8Array(4); unrankPerm(v,4,8,sp);
    for (let j=0;j<4;j++) ep[8+j]=sp[j];
    for (let k=0;k<10;k++){ const d=MOVE_CUBIE[P2[k]]; for (let j=8;j<12;j++) eo[j]=ep[d.ep[j]]; seMove[v*10+k]=encSe(eo); }
  }
  /* pruning tables by BFS */
  const goalSlice=encSlice(decode(SOLVED).ep);
  function bfs(sizeA,sizeB,moves,moveA,moveB,startA,startB){
    const t=new Uint8Array(sizeA*sizeB).fill(255), q=new Int32Array(sizeA*sizeB);
    let head=0,tail=0; const s=startA*sizeB+startB; t[s]=0; q[tail++]=s;
    const nm=moves.length;
    while(head<tail){
      const cur=q[head++], a=(cur/sizeB)|0, b=cur-a*sizeB, d=t[cur]+1;
      for (let i=0;i<nm;i++){
        const na=moveA[a*nm+i], nb=moveB[b*nm+i], n=na*sizeB+nb;
        if (t[n]===255){ t[n]=d; q[tail++]=n; }
      }
    }
    return t;
  }
  const prune1a=bfs(NT,NS,Array.from({length:18},(_,i)=>i),twistMove,sliceMove,0,goalSlice);
  const prune1b=bfs(NF,NS,Array.from({length:18},(_,i)=>i),flipMove,sliceMove,0,goalSlice);
  const prune2a=bfs(NC,NSE,P2,cpMove,seMove,0,0);
  const prune2b=bfs(NC,NSE,P2,udMove,seMove,0,0);
  T={twistMove,flipMove,sliceMove,cpMove,udMove,seMove,prune1a,prune1b,prune2a,prune2b,goalSlice,buildMs:Date.now()-t0};
  return T;
}

/* ---------- two-phase search ---------- */
function solve(state,opts){
  opts=opts||{};
  if(!T) buildTables();
  const maxLen=opts.maxLen||30, nodeLimit=opts.nodeLimit||20000000, target=opts.targetLen||0;
  const t0=Date.now();
  let best=null, bestLen=maxLen+1, nodes=0, aborted=false;
  const path1=[], path2=[];
  const tw0=encTwist(state.co), fl0=encFlip(state.eo), sl0=encSlice(state.ep);

  function phase2(cub,lastFace,maxDepth){
    const c0=encCorner(cub.cp), u0=encUd(cub.ep), s0=encSe(cub.ep);
    let found=null;
    function dfs(c,u,s,d,prev){
      if(++nodes>nodeLimit){ aborted=true; return; }
      const h=Math.max(T.prune2a[c*NSE+s],T.prune2b[u*NSE+s]);
      if(h>d) return;
      if(d===0){ if(c===0&&u===0&&s===0) found=path2.slice(); return; }
      for(let k=0;k<10;k++){
        const m=P2[k], f=(m/3)|0;
        if(f===prev || (prev>=0 && f<prev && prev-f===3)) continue;
        path2.push(m);
        dfs(T.cpMove[c*10+k],T.udMove[u*10+k],T.seMove[s*10+k],d-1,f);
        path2.pop();
        if(aborted||found) return;
      }
    }
    for(let d=0;d<=maxDepth;d++){
      dfs(c0,u0,s0,d,lastFace);
      if(found||aborted) break;
    }
    return found;
  }

  function dfs1(tw,fl,sl,d,prev){
    if(++nodes>nodeLimit){ aborted=true; return; }
    const h=Math.max(T.prune1a[tw*NS+sl],T.prune1b[fl*NS+sl]);
    if(h>d) return;
    if(d===0){
      if(tw===0&&fl===0&&sl===T.goalSlice){
        let cub=state;
        for(const m of path1) cub=applyCubieMove(cub,m);
        const lastFace=path1.length?(path1[path1.length-1]/3)|0:-1;
        const budget=bestLen-1-path1.length;
        if(budget<0) return;
        const p2=phase2(cub,lastFace,budget);
        if(p2 && path1.length+p2.length<bestLen){
          best=path1.concat(p2); bestLen=best.length;
        }
      }
      return;
    }
    for(let m=0;m<18;m++){
      const f=(m/3)|0;
      if(f===prev || (prev>=0 && f<prev && prev-f===3)) continue;
      if(path1.length+1>=bestLen) return;
      path1.push(m);
      dfs1(T.twistMove[tw*18+m],T.flipMove[fl*18+m],T.sliceMove[sl*18+m],d-1,f);
      path1.pop();
      if(aborted) return;
      if(bestLen<=target) return;
    }
  }
  for(let d=0;d<=12 && d<bestLen;d++){
    dfs1(tw0,fl0,sl0,d,-1);
    if(aborted||bestLen<=target) break;
  }
  return {moves:best,length:best?best.length:-1,ms:Date.now()-t0,nodes,aborted};
}
function simplify(moves){
  const st=[];
  for(const m of moves){
    const f=(m/3)|0;
    if(st.length && ((st[st.length-1]/3)|0)===f){
      const p=st.pop(); const q=(p%3+1)+(m%3+1);
      if(q%4!==0) st.push(f*3+((q%4)-1));
    } else st.push(m);
  }
  return st;
}
function parseMoves(str){
  const out=[], re=/([URFDLB])(2?'?)/gi; let mm;
  while((mm=re.exec(str))){
    const f=FACE_CHARS.indexOf(mm[1].toUpperCase());
    const s=mm[2];
    out.push(f*3+(s===""?0:s==="2"?1:s==="2'"?1:2));
  }
  return out;
}

/* ---------- helpers for the reverse search ---------- */
function inverseCubie(s){
  const cp=new Int8Array(8), co=new Int8Array(8), ep=new Int8Array(12), eo=new Int8Array(12);
  for (let j=0;j<8;j++){ let p=0; while(s.cp[p]!==j) p++; cp[j]=p; co[j]=(3-s.co[p])%3; }
  for (let j=0;j<12;j++){ let p=0; while(s.ep[p]!==j) p++; ep[j]=p; eo[j]=s.eo[p]; }
  return {cp,co,ep,eo};
}
const invertMoves = ms => ms.slice().reverse().map(m=>((m/3)|0)*3+(2-m%3));

const movesToString = ms => ms.map(m=>MOVE_NAME[m]).join(' ');
module.exports.buildTables=buildTables;
module.exports.solve=solve;
module.exports.parseMoves=parseMoves;
module.exports.movesToString=movesToString;
module.exports.simplify=simplify;
module.exports.inverseCubie=inverseCubie;
module.exports.invertMoves=invertMoves;
module.exports.tables=()=>T;
