"""python3 scripts/gwangjin.py OA-18656.csv OA-18681.csv seoul_municipalities_geo.json
서울 열린데이터광장 광진구 일반·휴게음식점, 통계청 시군구 경계(southkorea/seoul-maps, 2013).
"""
import csv, json, re, sys
from math import sin, cos, tan, atan2, sqrt, hypot, radians, degrees
from pathlib import Path

# EPSG:5174 Bessel 중부원점 → WGS84 (https://epsg.io/5174.proj4)
def project(x, y):
    a, f = 6377397.155, 1/299.1528128
    e = f*(2-f)
    def arc(p):
        return a*((1-e/4-3*e**2/64-5*e**3/256)*p
            -(3*e/8+3*e**2/32+45*e**3/1024)*sin(2*p)
            +(15*e**2/256+45*e**3/1024)*sin(4*p)-35*e**3/3072*sin(6*p))
    p = radians(38)
    m = arc(p)+y-500000
    for _ in range(5):
        p += (m-arc(p))/a
    n = a/sqrt(1-e*sin(p)**2)
    d, t, c = (x-200000)/n, tan(p)**2, e*cos(p)**2/(1-e)
    lon = radians(127.002890277778)+(d-(1+2*t+c)*d**3/6)/cos(p)
    lat = p-(1+c)*tan(p)*(d*d/2-(5+3*t+10*c-4*c*c-9*e/(1-e))*d**4/24)
    n = a/sqrt(1-e*sin(lat)**2)
    x,y,z = n*cos(lat)*cos(lon), n*cos(lat)*sin(lon), n*(1-e)*sin(lat)
    u,v,w = [radians(s/3600) for s in (-1.162,2.347,1.592)]
    k = 1.000006342
    x,y,z = k*(x-w*y+v*z)-145.907,k*(w*x+y-u*z)+505.034,k*(-v*x+u*y+z)+685.756
    for _ in range(5):
        n = 6378137/sqrt(1-0.00669438*sin(lat)**2)
        lat = atan2(z+0.00669438*n*sin(lat),hypot(x,y))
    return round(degrees(lat),6),round(degrees(atan2(y,x)),6)

def write(name, data):
    Path('lib/'+name+'.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
features=json.loads(Path(sys.argv[3]).read_text())['features']
ring=next(f for f in features if f['properties']['name']=='광진구')['geometry']['coordinates'][0]
write('gwangjin-border',[[round(x,6),round(y,6)] for x,y in ring])
rows=[]
buildings={}
for path in sys.argv[1:3]:
    with open(path,encoding='cp949',newline='') as src:
        for r in csv.DictReader(src):
            if r['영업상태코드']!='01' or r['개방자치단체코드']!='3040000': continue
            address=r['도로명주소'].split(',')[0].split('(')[0].strip()
            x,y=r['좌표정보(X)'].strip(),r['좌표정보(Y)'].strip()
            point=project(float(x),float(y)) if x and y else None
            if point and address: buildings.setdefault(address,set()).add(point)
            rows.append((r,address,point))
data={}
for r,address,point in rows:
    if re.search(r'능동로 209(?![0-9-])|군자동 98(?![0-9-])',r['도로명주소']+' '+r['지번주소']): continue
    name=' '.join(r['사업장명'].split())
    kind=r['업태구분명'].strip()
    if kind in ('편의점','푸드트럭','백화점','철도역구내','극장'): continue
    if not point and len(buildings.get(address,[]))==1: point=next(iter(buildings[address]))
    if not point or not name: continue
    lat,lng=point
    if not (37.52<lat<37.58 and 127.05<lng<127.13): continue
    cafe=bool(re.search('카페|까페|커피|다방|찻집|coffee|cafe|스타벅스|투썸플레이스',kind+name,re.I))
    if name=="오스테리아현": cafe=False
    data[name.replace(' ',''),point]=[r['관리번호'],name,lat,lng,int(cafe)]
write('gwangjin',sorted(data.values()))
print(len(data),sum(x[-1] for x in data.values()),len(ring))
print([v for v in data.values() if '스타벅스 어린이' in v[1]])
