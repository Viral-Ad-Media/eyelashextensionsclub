import math
GOLD="#e8b923"; INK="#1d1a17"
def qpt(p0,p1,p2,t): return ((1-t)**2*p0[0]+2*(1-t)*t*p1[0]+t*t*p2[0], (1-t)**2*p0[1]+2*(1-t)*t*p1[1]+t*t*p2[1])
def qtan(p0,p1,p2,t): return (2*(1-t)*(p1[0]-p0[0])+2*t*(p2[0]-p1[0]), 2*(1-t)*(p1[1]-p0[1])+2*t*(p2[1]-p1[1]))
def taper(p0,p1,p2,w0,w1,steps=24):
    L=[];R=[]
    for i in range(steps+1):
        t=i/steps; x,y=qpt(p0,p1,p2,t); dx,dy=qtan(p0,p1,p2,t); l=math.hypot(dx,dy) or 1
        nx,ny=-dy/l,dx/l; w=(w0+(w1-w0)*t)/2
        L.append((x+nx*w,y+ny*w)); R.append((x-nx*w,y-ny*w))
    pts=L+R[::-1]
    return f'<path d="M'+" L".join(f"{x:.1f} {y:.1f}" for x,y in pts)+f' Z" fill="{GOLD}"/>' + f'<circle cx="{qpt(p0,p1,p2,1)[0]:.1f}" cy="{qpt(p0,p1,p2,1)[1]:.1f}" r="{w1/2:.1f}" fill="{GOLD}"/>'
def glyph(cx=256, cy=214, w=310, sag=74, stroke=26, lash_len=104, n=7, brow=True, base=24, tip=7, curl=0.5):
    x0,x1=cx-w/2,cx+w/2; c=(cx,cy+2*sag); a=(x0,cy); b=(x1,cy)
    out=[f'<path d="M{x0:.1f} {cy:.1f} Q{c[0]:.1f} {c[1]:.1f} {x1:.1f} {cy:.1f}" fill="none" stroke="{GOLD}" stroke-width="{stroke}" stroke-linecap="round"/>']
    for i in range(n):
        t=0.1+0.8*i/(n-1); px,py=qpt(a,c,b,t); dx,dy=qtan(a,c,b,t); l=math.hypot(dx,dy)
        nx,ny=-dy/l,dx/l
        if ny<0: nx,ny=-nx,-ny
        side=(t-0.5)*2   # -1 left .. 1 right
        ln=lash_len*(0.8+0.2*math.cos(side*math.pi/2))
        ex,ey=px+nx*ln+side*ln*curl*0.55, py+ny*ln - abs(side)*ln*curl*0.15
        mx,my=px+nx*ln*0.6, py+ny*ln*0.6
        out.append(taper((px,py),(mx,my),(ex,ey),base,tip))
    if brow:
        out.append(f'<path d="M{cx-w*0.36:.1f} {cy-62:.1f} Q{cx:.1f} {cy-116:.1f} {cx+w*0.36:.1f} {cy-62:.1f}" fill="none" stroke="{GOLD}" stroke-opacity=".5" stroke-width="12" stroke-linecap="round"/>')
    return "\n".join(out)
def icon(kind):
    glow='<defs><radialGradient id="g" cx="50%" cy="42%" r="58%"><stop offset="0" stop-color="#e8b923" stop-opacity=".2"/><stop offset="1" stop-color="#e8b923" stop-opacity="0"/></radialGradient></defs>'
    if kind=="full":
        body=f'<rect width="512" height="512" rx="112" fill="{INK}"/><rect width="512" height="512" rx="112" fill="url(#g)"/>'+glyph()
    elif kind=="maskable":
        body=f'<rect width="512" height="512" fill="{INK}"/><rect width="512" height="512" fill="url(#g)"/><g transform="translate(256 256) scale(.74) translate(-256 -256)">{glyph()}</g>'
    elif kind=="apple":
        body=f'<rect width="512" height="512" fill="{INK}"/><rect width="512" height="512" fill="url(#g)"/><g transform="translate(256 256) scale(.88) translate(-256 -256)">{glyph()}</g>'
    elif kind=="small":
        body=f'<rect width="512" height="512" rx="116" fill="{INK}"/>'+glyph(cy=150, w=360, sag=72, stroke=50, lash_len=150, n=5, brow=False, base=48, tip=30, curl=0.35)
    elif kind=="mark":   # transparent glyph only, for use on light/dark surfaces
        body=glyph()
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{glow}{body}</svg>'
for k in ["full","maskable","small","apple","mark"]:
    open(f"./{k}.svg","w").write(icon(k))
