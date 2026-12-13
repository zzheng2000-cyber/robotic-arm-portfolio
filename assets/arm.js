/* Orthographic renderer for the eight rigid iiwa links. Joint positions come
   from measured simulation samples. No WebGL, CDN or server is needed. */
const ArmView = (() => {
  const {cos, sin, min, max, hypot, pow, abs, exp} = Math;
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const apply = (r,v) => [dot(r[0],v),dot(r[1],v),dot(r[2],v)];
  const add = (a,b) => a.map((x,i)=>x+b[i]);
  const transpose = m => m[0].map((_,c)=>m.map(row=>row[c]));
  const mul = (a,b) => transpose(transpose(b).map(c=>apply(a,c)));
  function rpy(x,y,z) {
    const a=cos(x),b=cos(y),c=cos(z),l=sin(x),m=sin(y),n=sin(z);
    return [[c*b,c*m*l-n*a,c*m*a+n*l],[n*b,n*m*l+c*a,n*m*a-c*l],[-m,b*l,b*a]];
  }
  const joints = STUDY.origins.map(([p,angles])=>[p,rpy(...angles)]);
  function forward(q) {
    let p=[0,0,0], R=rpy(0,0,0);
    const frames=[{p,R}];
    q.forEach((v,i)=>{
      const [delta,axis] = joints[i];
      p=add(p,apply(R,delta));
      R=mul(mul(R,axis),rpy(0,0,v));
      frames.push({p,R});
    });
    return {frames, tip:add(p,apply(R,STUDY.flange))};
  }

  // The archive stores xyz, area-weighted normal, then triangle indices.
  const bytes=Uint8Array.from(atob(MESH), s=>s.charCodeAt(0)).buffer;
  let offset=0;
  const mesh=Array.from({length:8},()=>{
    const [n,f,painted]=new Int32Array(bytes,offset,3);offset+=12;
    const v=new Float32Array(bytes,offset,n*6);offset+=n*24;
    const idx=new Int32Array(bytes,offset,f*3);offset+=f*12;
    return {v,idx,painted};
  });
  STUDY.traces.forEach(t=>{
    const poses=t.q.map(forward);
    t.tips=t.recorded;
    // A fixed view of all sampled poses keeps the base and floor stationary.
    t.bounds=poses.flatMap(f=>[...f.frames.map(link=>link.p),f.tip]);
  });

  function make(canvas) {
    const ctx=canvas.getContext('2d');
    const layer=document.createElement('canvas'), paint=layer.getContext('2d');
    const work=mesh.map(m=>new Float32Array(m.v.length));
    let image,depth,w,h,sm,ratio,fit;
    function resize(width,height,dpr) {
      const W=Math.round(width*dpr),H=Math.round(height*dpr);
      if (!W||!H||W===w && H===h) return;
      w=canvas.width=layer.width=W;
      h=canvas.height=layer.height=H;
      ratio=dpr;sm=min(w,h);
      depth=new Float32Array(w*h);
      image=paint.createImageData(w,h);
    }
    function drawLink(m,s,view,t,scale) {
      const v=m.v, ix=m.idx;
      const [[xx,xy,xz],[yx,yy,yz],[zx,zy,zz]]=view;
      const ox=t[0],oy=t[1],oz=t[2];
      for (let j=0;j<v.length;j+=6) {
        let x=v[j],y=v[j+1],z=v[j+2];
        s[j]=ox+scale*(xx*x+xy*y+xz*z);
        s[j+1]=oy+scale*(yx*x+yy*y+yz*z);
        s[j+2]=oz+scale*(zx*x+zy*y+zz*z);
        x=v[j+3];y=v[j+4];z=v[j+5];
        const nx=xx*x+xy*y+xz*z,ny=yx*x+yy*y+yz*z,nz=zx*x+zy*y+zz*z;
        // An overhead softbox, two reflected strips and a cool grazing light.
        const key=max(0,-.47*nx-.73*ny+.493*nz);
        const sky=max(0,-ny),fill=max(0,.86*nx-.48*ny+.17*nz);
        const spec=pow(max(0,-.26*nx-.414*ny+.872*nz),52);
        const glint=pow(max(0,.528*nx-.25*ny+.812*nz),84);
        const edge=pow(1-min(1,abs(nz)),3);
        const light=.37+.56*key+.095*sky+.23*fill;
        const strip=exp(-115*(nx-.65)**2)*max(0,.38-ny)*max(0,nz);
        const shine=90*spec+92*glint+44*strip+31*edge;
        if (m.painted) {
          s[j+3]=min(255,268*light+shine);
          s[j+4]=max(17,108*light*light+shine*.95+17*fill);
          s[j+5]=max(5,17*light*light+shine*.94+14*edge);
        } else {
          const metal=14+key*47+sky*44+fill*48+shine*1.44+edge*42;
          s[j+3]=metal*.88;s[j+4]=metal*.97;s[j+5]=metal*1.04;
        }
      }
      const pixels=image.data;
      for(let j=0;j<ix.length;j+=3){
        const a=ix[j]*6,b=ix[j+1]*6,c=ix[j+2]*6;
        const ax=s[a],ay=s[a+1],bx=s[b],by=s[b+1],cx=s[c],cy=s[c+1];
        const denom=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
        if (abs(denom)<.0001) continue;
        const x0=max(0,Math.floor(min(ax,bx,cx))),y0=max(0,Math.floor(min(ay,by,cy)));
        const x1=min(w-1,Math.ceil(max(ax,bx,cx))),y1=min(h-1,Math.ceil(max(ay,by,cy)));
        const ux=(cy-ay)/denom,uy=(ax-cx)/denom,vx=(ay-by)/denom,vy=(bx-ax)/denom;
        for(let row=y0;row<=y1;row++){
          let u=(x0+.5-ax)*ux+(row+.5-ay)*uy,v=(x0+.5-ax)*vx+(row+.5-ay)*vy;
          for(let i=row*w+x0,end=row*w+x1;i<=end;i++,u+=ux,v+=vx){
            const f=1-u-v;
            if (f<-.00005||u<-.00005||v<-.00005)continue;
            const z=f*s[a+2]+u*s[b+2]+v*s[c+2];
            if (z<=depth[i]) continue;
            depth[i]=z;
            const b4=i*4;
            pixels[b4]=f*s[a+3]+u*s[b+3]+v*s[c+3];
            pixels[b4+1]=f*s[a+4]+u*s[b+4]+v*s[c+4];
            pixels[b4+2]=f*s[a+5]+u*s[b+5]+v*s[c+5];
            pixels[b4+3]=255;
          }
        }
      }
    }
    function shadow(x,y,rx,ry,power) {
      ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
      const gradient=ctx.createRadialGradient(0,0,.01,0,0,1);
      gradient.addColorStop(0,'rgba(32,30,23,'+power+')');
      gradient.addColorStop(.45,'rgba(42,36,24,'+(power*.46)+')');
      gradient.addColorStop(1,'rgba(48,40,25,0)');
      ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    function render(trace,value,az,el,showPath=true) {
      if (!w||!h) return;
      const i=Math.floor(value),k=value-i;
      const q=trace.q[i].map((x,j)=>x*(1-k)+trace.q[min(i+1,trace.q.length-1)][j]*k);
      const {frames}=forward(q);
      const tip=trace.tips[i].map((x,j)=>x*(1-k)+trace.tips[min(i+1,trace.q.length-1)][j]*k);
      const ca=cos(az),sa=sin(az),ce=cos(el),se=sin(el);
      const cam=[[-sa,ca,0],[ca*se,sa*se,-ce],[ca*ce,sa*ce,se]];
      const proj=p=>apply(cam,p);
      const pts=frames.map(f=>proj(f.p));pts.push(proj(tip));
      if(!fit||fit.trace!==trace||fit.az!==az||fit.el!==el){
        const bounds=trace.bounds.map(proj);
        const X=bounds.map(p=>p[0]),Y=bounds.map(p=>p[1]);
        fit={trace,az,el,left:min(...X,-.025),right:max(...X,.025),top:min(...Y),bottom:max(...Y)};
      }
      const {left,right,top,bottom}=fit;
      const scale=min(w*.88/(right-left+.29),h*.925/(bottom-top+.215));
      const offX=w*.50-scale*(left+right)/2;
      const offY=h*.51-scale*(top+bottom-.012)/2;
      const map=p=>[offX+p[0]*scale,offY+p[1]*scale,p[2]*scale];
      const project=p=>map(proj(p));
      ctx.clearRect(0,0,w,h);
      ctx.save();
      const wash=ctx.createRadialGradient(offX,offY,sm*.05,offX,offY,sm*.65);
      wash.addColorStop(0,'rgba(85,87,80,.21)');wash.addColorStop(1,'rgba(85,87,80,0)');
      ctx.lineWidth=ratio*.78;ctx.strokeStyle=wash;ctx.beginPath();
      const line=(p,q)=>{ctx.moveTo(...project(p).slice(0,2));ctx.lineTo(...project(q).slice(0,2));};
      for(let j=-14;j<=14;j++){
        line([j*.10,-1.5,0],[j*.10,1.5,0]);line([-1.5,j*.10,0],[1.5,j*.10,0]);
      }
      ctx.stroke();
      ctx.beginPath();ctx.ellipse(offX,offY,.225*scale,.225*scale*se,0,0,Math.PI*2);
      ctx.strokeStyle='rgba(63,64,59,.27)';ctx.stroke();
      shadow(offX,offY,.24*scale,.24*scale*se,.4);
      shadow(offX,offY,.15*scale,.15*scale*se,.56);
      shadow(offX+.08*scale,offY+.008*scale,.31*scale,.12*scale,.12);
      ctx.restore();
      if(showPath){
        const curve=trace.tips.map(project);
        ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
        ctx.beginPath();curve.forEach(([x,y])=>ctx.lineTo(x,y));
        ctx.strokeStyle='rgba(32,77,87,.46)';ctx.lineWidth=1.25*ratio;
        ctx.setLineDash([3*ratio,5*ratio]);ctx.stroke();ctx.setLineDash([]);
        ctx.beginPath();curve.slice(0,i+1).forEach(([x,y])=>ctx.lineTo(x,y));
        ctx.lineTo(...project(tip).slice(0,2));ctx.strokeStyle='#237675';
        ctx.lineWidth=2.05*ratio;ctx.stroke();ctx.restore();
      }
      image.data.fill(0);depth.fill(-Infinity);
      for (let j=0;j<8;j++)drawLink(mesh[j],work[j],mul(cam,frames[j].R),map(pts[j]),scale);
      paint.putImageData(image,0,0);ctx.drawImage(layer,0,0);
      if(showPath){
        const [x,y]=project(tip);
        ctx.fillStyle='#237675';ctx.strokeStyle='#fcfdf9';
        ctx.lineWidth=2*ratio;ctx.beginPath();ctx.arc(x,y,4.6*ratio,0,Math.PI*2);ctx.fill();ctx.stroke();
      }
      return {tip:project(tip),positions:pts.map(map),q};
    }
    return {render,resize};
  }
  return {make,forward};
})();
