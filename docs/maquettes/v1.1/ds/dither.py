import zlib,struct,math
def bayer(n):
    m=[[0]]
    while len(m)<n:
        k=len(m);nm=[[0]*(2*k) for _ in range(2*k)]
        for y in range(k):
            for x in range(k):
                v=m[y][x]*4
                nm[y][x]=v;nm[y][x+k]=v+2;nm[y+k][x]=v+3;nm[y+k][x+k]=v+1
        m=nm
    return m
B=bayer(8)
def png(path,w,h,f,block=2):
    rows=b''
    for y in range(h):
        r=b'\x00'
        for x in range(w):
            gx,gy=x//block,y//block
            d=f(gx*block+block/2,gy*block+block/2)
            t=(B[gy%8][gx%8]+0.5)/64
            a=255 if d>t else 0
            r+=bytes((255,255,255,a))
        rows+=r
    def chunk(t,d):return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    data=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(rows,9))+chunk(b'IEND',b'')
    open(path,'wb').write(data)
ease=lambda t:max(0,min(1,t))
for L in (160,400):
    png(f'fade-down-{L}.png',16,L,lambda x,y:ease(1-y/L))
    png(f'fade-right-{L}.png',L,16,lambda x,y:ease(1-x/L))
png('fade-radial-480.png',480,480,lambda x,y:ease(1-math.hypot(x-240,y-240)/240))
png('fade-corner-480.png',480,480,lambda x,y:ease(1-math.hypot(x,y)/480))
