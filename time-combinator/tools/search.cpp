// Complete search of a level: every timeline two or three selves could make, so "none" means there is no way. For levels
// made of walls, floor, belts (> < ^ v), portals, doors, sockets, plates, up to two crates, and one battery that never
// runs out or a locker (J). A port of ../engine.js, with the taken-portal rule; "fuzz" prints random games to compare with it.
//   g++ -O3 -march=native -o /tmp/search search.cpp && /tmp/search 3 < map.txt     (selves; a room of 40 tiles takes seconds)
// More: a filter, then a number to run just that one order of portals and what is carried through them.
//   A fourth argument names the self who borrows from the locker: once that self takes the battery out, the locker is shut,
//   and everyone walks over it with whatever they hold.
//   k2: only wins where self 2 is not the one who puts the battery in the locker (k0, k1 the same)
// "vanish" as the filter: used portals are floor (L.vanish in engine.js), and crates can go through portals. Every way
//   that could happen is tried: "crate 0>1" is crate 0 through portal 1. Crates that came out are numbered after the map's.
// A locker here works like a socket with no door, which allows more than the game does. Take the J out of the map to
// see if anyone can win without it.
#include <bits/stdc++.h>
using namespace std; typedef unsigned long long u64; typedef signed char i8;
int w,h,N; vector<char> T; int st; vector<int> P,sock,plate; int bat0=-1; int NB[200][4],kind[200],dc[200],sc[200],bd[200],pi_[200],pc[200]; int opp[]={1,0,3,2,9}; int nc=0,NC=0; /* crates on the map, and with the ones that came out of a portal */ bool VAN=0;int THR[4]={-1,-1,-1,-1}; /* which crate goes into each portal */
// kind:0 floor-like,1 wall,2 door,3 portal,4 goal,5 socket,6 belt,7 plate
struct S{short pos[3];i8 b[3],s[3],via[3],dead[3];short cr[5];bool bad;bool fl;bool shut;bool pw[4];bool sealed[4];bool open[3];};
inline int occ(const S&a,int i){for(int k=0;k<N;k++)if(a.pos[k]==i&&!a.s[k]&&!a.dead[k])return k;return -1;}
inline int crat(const S&a,int i){for(int k=0;k<NC;k++)if(a.cr[k]==i)return k;return -1;}
void doors(const S&a,bool*o){for(int c=0;c<3;c++){int n=0,g=0;for(size_t j=0;j<sock.size();j++)if(sc[sock[j]]==c){n++;g+=a.pw[j];}o[c]=n&&n==g;int m=0,q=0;for(int i:plate)if(pc[i]==c){m++;q+=occ(a,i)>=0||crat(a,i)>=0;}if(m&&m==q)o[c]=1;}}
int OWN[4]={-1,-1,-1,-1}; /* the self whose portal it is, 9+c for crate c */ inline bool tak(const S&a,int q,int who){return a.sealed[q]||(OWN[q]>=0&&OWN[q]!=who);}inline bool blocked(const S&a,int i,int who){int k=kind[i];return k==1||(k==2&&!a.open[dc[i]])||(k==3&&!VAN&&tak(a,pi_[i],who));}
int BORROW=-1;
inline void enter(S&a,int k){int p=a.pos[k];if(a.fl&&p==bat0&&!a.b[k]){a.b[k]=1;a.fl=0;}
 if(kind[p]==5&&!(sc[p]==3&&a.shut)){int j=0;while(sock[j]!=p)j++;if(BORROW>=0&&sc[p]==3&&k==BORROW&&a.pw[j]&&!a.b[k])a.shut=1;if(!a.pw[j]&&a.b[k]){a.pw[j]=1;a.b[k]=0;}else if(a.pw[j]&&!a.b[k]){a.pw[j]=0;a.b[k]=1;}}
 if(kind[p]==3){int q=pi_[p];if(!tak(a,q,k)){a.s[k]=1;a.via[k]=q;a.sealed[q]=1;}}else if(kind[p]==4&&a.s[k]!=2)a.s[k]=2;}
inline void moveCr(S&a,int c,int i){if(kind[i]==3&&!tak(a,pi_[i],9+c)){a.cr[c]=-1;a.sealed[pi_[i]]=1;if(THR[pi_[i]]!=c)a.bad=1;}else a.cr[c]=i;}
inline bool fits(const S&a,int i,bool rider){int k=kind[i];if(!(k==0||k==6||k==7||(k==3&&VAN))||i==st)return 0;if(a.fl&&i==bat0)return 0;return rider||(crat(a,i)<0&&occ(a,i)<0);}
void step(S&a,const i8*act){
 int belt[3]={-1,-1,-1};bool wall[3]={0,0,0};
 { // riders: selves then crates
  int id[8],ps[8],n=0;for(int k=0;k<N;k++)if(!a.s[k]&&kind[a.pos[k]]==6){id[n]=k;ps[n++]=a.pos[k];}for(int c=0;c<NC;c++)if(a.cr[c]>=0&&kind[a.cr[c]]==6){id[n]=3+c;ps[n++]=a.cr[c];}
  if(n){bool al[8];int ds[8];for(int i=0;i<n;i++){al[i]=1;ds[i]=NB[ps[i]][bd[ps[i]]];}
   bool kill[8]={};for(int i=0;i<n;i++)for(int j=0;j<n;j++)if(i!=j&&ds[i]==ds[j])kill[i]=1;for(int i=0;i<n;i++)if(kill[i])al[i]=0;
   auto riderAt=[&](int t){for(int i=0;i<n;i++)if(al[i]&&ps[i]==t)return true;return false;};
   bool any=1;while(any){bool pr=0;any=0;for(int i=0;i<n;i++)if(al[i]){int to=ds[i];bool ok=1;if(id[i]<3){belt[id[i]]=bd[ps[i]];if(blocked(a,to,id[i])){ok=0;wall[id[i]]=1;}}
     else if(!fits(a,to,1))ok=0;
     if(ok&&(occ(a,to)>=0||crat(a,to)>=0)){if(riderAt(to)){any=1;continue;}ok=0;}
     if(ok){if(id[i]<3){a.pos[id[i]]=to;enter(a,id[i]);}else moveCr(a,id[i]-3,to);}
     al[i]=0;pr=1;}
    if(!pr)break;}
  }}
 bool pd[3]={0,0,0};for(int k=0;k<N;k++)if(!a.s[k]&&act[k]!=4&&!(wall[k]&&belt[k]==opp[act[k]]))pd[k]=1;
 {int cl[6],who[6],n=0;for(int k=0;k<N;k++)if(pd[k]){int to=NB[a.pos[k]][act[k]];cl[n]=to;who[n++]=k;int o=occ(a,to);if(crat(a,to)>=0||(o>=0&&!pd[o])){int by=NB[to][act[k]];if(by>=0){cl[n]=by;who[n++]=k;}}}
  bool kl[3]={};for(int i=0;i<n;i++)for(int j=0;j<n;j++)if(who[i]!=who[j]&&cl[i]==cl[j])kl[who[i]]=1;for(int k=0;k<N;k++)if(kl[k])pd[k]=0;}
 auto tr=[&](int k){int to=NB[a.pos[k]][act[k]];if(blocked(a,to,k))return 0;int o=occ(a,to),bx=crat(a,to),by=NB[to][act[k]];auto lv=[&](int q){return q>=0&&q!=k&&pd[q];};
  if(bx>=0){if(by<0)return 0;if(!fits(a,by,0))return lv(occ(a,by))?2:0;moveCr(a,bx,by);}
  else if(o>=0){if(lv(o))return 2;if(by<0||blocked(a,by,o)||crat(a,by)>=0)return 0;int o2=occ(a,by);if(o2>=0)return lv(o2)?2:0;a.pos[o]=by;enter(a,o);}
  a.pos[k]=to;enter(a,k);return 1;};
 while(pd[0]||pd[1]||pd[2]){bool pr=0;bool was[3]={pd[0],pd[1],pd[2]};for(int k=0;k<N;k++)if(was[k]&&pd[k]){if(tr(k)==2)continue;pd[k]=0;pr=1;}if(!pr)break;}
}
void turn(S&a,const i8*act){S base=a;step(a,act);bool d[3],op[3];doors(a,d);for(int i=0;i<3;i++)op[i]=d[i]&&!base.open[i];
 while(op[0]||op[1]||op[2]){S b=base;for(int i=0;i<3;i++)b.open[i]|=op[i];step(b,act);bool e[3];doors(b,e);bool ok=1;for(int i=0;i<3;i++)if(op[i]&&!e[i])ok=0;if(ok){a=b;break;}for(int i=0;i<3;i++)op[i]=op[i]&&e[i];}
 doors(a,a.open);for(int k=0;k<N;k++)if(!a.s[k]){int p=a.pos[k];if(kind[p]==2&&!a.open[dc[p]])a.dead[k]=1;}}
vector<int> idx,rev; // open tiles
u64 key(const S&a){u64 r=0;for(int k=0;k<N;k++){r=r<<6|(a.s[k]?(a.s[k]==1?62:63):idx[a.pos[k]]);r=r<<1|(a.s[k]?0:a.b[k]);}for(int c=0;c<NC;c++)r=r<<6|(a.cr[c]>=0?idx[a.cr[c]]:61);r=r<<1|a.fl;r=r<<1|a.shut;for(int j=0;j<4;j++)r=r<<1|a.pw[j];return r;}
vector<int> ORD;int BM;
S unkey(u64 r){S a{};for(int j=3;j>=0;j--){a.pw[j]=r&1;r>>=1;}a.shut=r&1;r>>=1;a.fl=r&1;r>>=1;for(int c=NC-1;c>=0;c--){int v=r&63;r>>=6;a.cr[c]=v==61?-1:rev[v];}for(size_t q=0;q<P.size();q++)if(THR[q]>=0&&a.cr[THR[q]]<0)a.sealed[q]=1;for(int k=N-1;k>=0;k--){a.b[k]=r&1;r>>=1;int p=r&63;r>>=6;if(p>=62){a.s[k]=p-61;a.pos[k]=0;if(p==62&&k<N-1){a.b[k]=BM>>k&1;a.via[k]=ORD[k];a.sealed[ORD[k]]=1;}}else a.pos[k]=rev[p];}doors(a,a.open);return a;}
struct HS{vector<u64>t;size_t n=0,m;HS():t(1<<14,0),m((1<<14)-1){}bool add(u64 k){k++;if(n*10>t.size()*6){vector<u64>o;o.swap(t);t.assign(o.size()*2,0);m=t.size()-1;n=0;for(u64 x:o)if(x)ins(x);}return ins(k);}bool ins(u64 k){size_t i=(k*0x9E3779B97F4A7C15ull>>20)&m;while(t[i]){if(t[i]==k)return 0;i=(i+1)&m;}t[i]=k;n++;return 1;}};
int main(int argc,char**argv){N=atoi(argv[1]);string mode=argc>2?argv[2]:"";int only=argc>3?atoi(argv[3]):-1;VAN=mode=="vanish"||mode=="fuzzv";if(argc>4)BORROW=atoi(argv[4]);string l;vector<string>R;while(getline(cin,l)&&l.size())if(l[0]!='@')R.push_back(l);
 h=R.size();w=R[0].size();S a0{};for(auto&r:R)for(char c:r){int i=T.size();T.push_back(c);kind[i]=0;dc[i]=sc[i]=bd[i]=pi_[i]=pc[i]=-1;if(c=='#')kind[i]=1;if(c=='S')st=i;if(c=='P'){kind[i]=3;pi_[i]=P.size();P.push_back(i);}if(c=='G')kind[i]=4;
  string D="DEF",Q="strJ",B="^v<>",L="pq";if(D.find(c)!=string::npos){kind[i]=2;dc[i]=D.find(c);}if(Q.find(c)!=string::npos){kind[i]=5;sc[i]=Q.find(c);sock.push_back(i);}if(B.find(c)!=string::npos){kind[i]=6;bd[i]=B.find(c);}if(L.find(c)!=string::npos){kind[i]=7;pc[i]=L.find(c);plate.push_back(i);}
  if(c=='b')bat0=i;if(c=='c')a0.cr[nc++]=i;}
 idx.assign(w*h,0);for(int i=0;i<w*h;i++)if(kind[i]!=1){idx[i]=rev.size();rev.push_back(i);}if(rev.size()>60||P.size()>4||w*h>199){puts("too many tiles");return 1;}
 int dx[]={0,0,-1,1},dy[]={-1,1,0,0};for(int i=0;i<w*h;i++)for(int d=0;d<4;d++){int x=i%w+dx[d],y=i/w+dy[d];NB[i][d]=x<0||y<0||x>=w||y>=h?-1:y*w+x;}
 auto init=[&](vector<int>o,int bm){S a=a0;a.fl=bat0>=0;for(int c=nc,q=0;q<(int)P.size();q++)if(THR[q]>=0)a.cr[c++]=P[q];a.pos[0]=st;for(int k=1;k<N;k++){a.pos[k]=P[o[k-1]];a.b[k]=bm>>(k-1)&1;}doors(a,a.open);return a;};
 if(mode.substr(0,4)=="fuzz"){mt19937 g(only);for(int run=0;run<500;run++){int b1=g()%2,b2=g()%2,cw=VAN?(int)(g()%(nc+1))-1:-1;THR[2]=cw;OWN[2]=cw>=0?9+cw:-1;NC=nc+(cw>=0);S a=init({1,0},b1|b2<<1);OWN[1]=0;OWN[0]=1;printf("R %d %d %d\n",b1,b2,cw);i8 A[3]={4,4,4};
   for(int t=0;t<120;t++){for(int k=0;k<3;k++)if(g()%3==0)A[k]=g()%5;if(a.s[0]&&a.s[1]&&a.s[2])break;turn(a,A);printf("%d%d%d",A[0],A[1],A[2]);bool dd=0;for(int k=0;k<3;k++){printf(" %d,%d,%d,%d",a.pos[k],a.b[k],a.s[k],a.dead[k]);dd|=a.dead[k];}printf(" %d",(int)a.fl);for(size_t j=0;j<sock.size();j++)printf("%d",(int)a.pw[j]);for(int c=0;c<NC;c++)printf(" %d",a.cr[c]);puts("");if(dd)break;}}return 0;}
 const char*AN[]={"up","down","left","right","wait"};vector<vector<int>>ords;{vector<int>pm(P.size());iota(pm.begin(),pm.end(),0);set<vector<int>>so;do so.insert(vector<int>(pm.begin(),pm.begin()+N-1));while(next_permutation(pm.begin(),pm.end()));ords.assign(so.begin(),so.end());}
 int g=0;for(auto&o:ords)for(int bm=bat0<0&&!count(T.begin(),T.end(),'J')?0:(1<<(N-1))-1;bm>=0;bm--){if(only>=0&&g++!=only)continue;ORD=o;BM=bm;
  // every way crates could go through the portals the selves leave alone: none, one of the map's, or one that came out of another
  vector<array<int,4>>ways;{array<int,4>wy;function<void(int)>rec=[&](int q){if(q==(int)P.size()){int m=nc,num[4];bool ok=1;for(size_t j=0;j<P.size();j++)num[j]=wy[j]>=0?m++:-1;
     for(size_t j=0;j<P.size();j++)if(wy[j]>=nc){int from=wy[j]-nc;if(num[from]<0||from==(int)j)ok=0;}
     for(size_t i=0;i<P.size();i++)for(size_t j=0;j<i;j++)if(wy[i]>=0&&wy[i]==wy[j])ok=0;
     if(ok&&m<=5){array<int,4>z=wy;for(size_t j=0;j<P.size();j++)if(z[j]>=nc)z[j]=num[z[j]-nc];ways.push_back(z);}return;}
    wy[q]=-1;rec(q+1);if(VAN&&nc&&find(o.begin(),o.end(),q)==o.end())for(int c=0;c<nc+(int)P.size();c++){wy[q]=c;rec(q+1);}wy[q]=-1;};wy.fill(-1);rec(0);}
  for(auto&wy:ways){for(int&q:OWN)q=-1;for(int k=0;k<N-1;k++)OWN[o[k]]=k;NC=nc;for(size_t q=0;q<P.size();q++){THR[q]=wy[q];if(wy[q]>=0){OWN[q]=9+wy[q];NC++;}}
  S a=init(o,bm);
  vector<u64>Q{key(a)};vector<unsigned>par{0};vector<unsigned char>ac{0};HS seen;seen.add(Q[0]);long fin=-1;
  for(size_t hd=0;hd<Q.size()&&fin<0;hd++){S b0=unkey(Q[hd]);int tot=1;for(int k=0;k<N;k++)if(!b0.s[k])tot*=5;
   for(int n=0;n<tot;n++){S b=b0;i8 A[3]={4,4,4};int x=n;for(int k=0;k<N;k++)if(!b.s[k]){A[k]=x%5;x/=5;}turn(b,A);bool bad=b.bad,done=1;for(size_t q=0;q<P.size();q++)if(THR[q]>=0&&!b.sealed[q])done=0;
    for(int k=0;k<N&&!bad;k++){if(b.dead[k])bad=1;else if(k<N-1){if(b.s[k]==2)bad=1;else if(b.s[k]==1){if(b.via[k]!=o[k]||b.b[k]!=(bm>>k&1))bad=1;}else done=0;}else{if(b.s[k]==1)bad=1;if(b.s[k]!=2)done=0;}}
    if(bad)continue;
    if(mode[0]=='k'&&mode.size()==2){bool z=0;for(size_t j=0;j<sock.size();j++)if(sc[sock[j]]==3&&!b0.pw[j]&&b.pw[j]&&b.pos[mode[1]-'0']==sock[j])z=1;if(z)continue;}
    u64 q=key(b);if(!seen.add(q))continue;Q.push_back(q);par.push_back(hd);ac.push_back(A[0]+5*A[1]+25*A[2]);if(done){fin=Q.size()-1;break;}}
   if(Q.size()>150000000){puts("TOO BIG");break;}}
  printf("order");for(int q:o)printf(" %d",q);for(size_t q=0;q<P.size();q++)if(THR[q]>=0)printf(" crate %d>%d",THR[q],(int)q);printf(" carry %d: %zu states, %s",bm,Q.size(),fin<0?"none":"SOLVED");
  if(fin>=0){vector<long>v;for(long i=fin;i>0;i=par[i])v.push_back(i);reverse(v.begin(),v.end());printf(" in %zu",v.size());for(int k=0;k<N;k++){printf("\n  %d:",k);u64 pr=Q[0];for(long i:v){if(!unkey(pr).s[k]){int q=ac[i];for(int z=0;z<k;z++)q/=5;printf(" %s",AN[q%5]);}pr=Q[i];}}}
  puts("");fflush(stdout);}}
}
