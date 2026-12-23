// View-relative directional key below the same orthographic camera in both renderers.
export function makeShadowView(T,model,cam,sun){
 const box=model.userData.worldBounds?.isBox3?model.userData.worldBounds:new T.Box3().setFromObject(model),center=box.getCenter(new T.Vector3()),radius=Math.max(.4,box.getSize(new T.Vector3()).length()*.51);
 const cl=new T.OrthographicCamera(-radius,radius,radius,-radius,.03,4*radius+.25),L=sun.clone().applyQuaternion(cam.quaternion).normalize();
 cl.position.copy(center).addScaledVector(L,2*radius+.12);if(Math.abs(L.y)>.98)cl.up.set(0,0,1);cl.lookAt(center);cl.updateMatrixWorld();cl.updateProjectionMatrix();const matrix=new T.Matrix4().multiplyMatrices(cl.projectionMatrix,cl.matrixWorldInverse);
 return {cl,matrix,radius};
}
// Fallback renders the meshes into a small light-space depth buffer before projecting visibility.
export function softwareShadows(T,model,cam,sun,ink,dim=360){
 const {matrix,radius}=makeShadowView(T,model,cam,sun),zbuf=new Float32Array(dim*dim).fill(Infinity);const sm=new T.Matrix4();
 for(const o of model.children){
 if(o.material===ink||!o.visible)continue;const g=o.geometry,pos=g.attributes.position,idx=g.index?.array;if(!pos)continue;const x=pos.array,mat=sm.multiplyMatrices(matrix,o.matrixWorld).elements;
 let p=g.userData.lightPos;if(!p||p.length!==pos.count*3)g.userData.lightPos=p=new Float32Array(pos.count*3);
 for(let i=0;i<x.length;i+=3){const a=x[i],b=x[i+1],c=x[i+2];p[i]=((mat[0]*a+mat[4]*b+mat[8]*c+mat[12])*.5+.5)*(dim-1);p[i+1]=((mat[1]*a+mat[5]*b+mat[9]*c+mat[13])*.5+.5)*(dim-1);p[i+2]=(mat[2]*a+mat[6]*b+mat[10]*c+mat[14])*.5+.5}
 if(!o.userData.castKeyShadow)continue;const count=idx?idx.length:pos.count;
 for(let j=0;j<count;j+=3){const a=3*(idx?idx[j]:j),b=3*(idx?idx[j+1]:j+1),c=3*(idx?idx[j+2]:j+2);
 const ax=p[a],ay=p[a+1],az=p[a+2],bx=p[b]-ax,by=p[b+1]-ay,bz=p[b+2]-az,cx=p[c]-ax,cy=p[c+1]-ay,cz=p[c+2]-az,det=bx*cy-by*cx;if(Math.abs(det)<.0001)continue;
 const x0=Math.max(0,Math.ceil(ax+Math.min(0,bx,cx)-.5)),x1=Math.min(dim-1,Math.floor(ax+Math.max(0,bx,cx)-.5)),y0=Math.max(0,Math.ceil(ay+Math.min(0,by,cy)-.5)),y1=Math.min(dim-1,Math.floor(ay+Math.max(0,by,cy)-.5)),ux=cy/det,uy=-cx/det,vx=-by/det,vy=bx/det;
 for(let y=y0;y<=y1;y++){let u=(x0+.5-ax)*ux+(y+.5-ay)*uy,v=(x0+.5-ax)*vx+(y+.5-ay)*vy;for(let x=x0,k=y*dim+x;x<=x1;x++,k++,u+=ux,v+=vx){if(u<0||v<0||u+v>1)continue;let z=az+bz*u+cz*v;if(z<zbuf[k])zbuf[k]=z}}
 }}
 return (g,i,light)=>{const p=g.userData.lightPos,k=3*i,x=Math.max(1,Math.min(dim-2,Math.round(p[k]))),y=Math.max(1,Math.min(dim-2,Math.round(p[k+1]))),h=y*dim+x;
 const z=p[k+2]-(.008+.009*(1-Math.abs(light)))/(radius*4+.22);
 return ((z>zbuf[h-1-dim])+(z>zbuf[h+1-dim])+(z>zbuf[h-1+dim])+(z>zbuf[h+1+dim]))*.25;
 };
}
