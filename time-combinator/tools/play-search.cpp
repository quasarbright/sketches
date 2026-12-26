// Finds the shortest way through a level that you could really play: every stretch of your life has to hold on its own,
// as the game asks when you go into a portal. Knows walls, belts, powered belts, doors, plates, sockets, batteries with
// any charge, wall batteries, crates, crumbling floor, portals and powered portals. No lockers, no two-room levels.
// HOLD=must only counts timelines where somebody walks through a door that has stayed open since they stood on its plate
// themselves; HOLD=never throws those out. "none" with must proves that can't be done, "none" with never that it's needed.
// POWER=must and POWER=never do the same for the last of you walking through a door on the battery you put in its socket yourself.
// NEVER=<trick> throws out timelines where the last world uses a trick, MUST=<trick> keeps only those. "none" with NEVER proves a
// level needs it. gooc: a crate goes over a used portal; goos: a self does; pit: a crate falls in (PIT2=1: at least two do);
// hands: someone walks over a full socket with a battery in their hands; carry: a past self holds a battery it didn't have at that
// moment the first time; ride: a powered belt runs under a past self that didn't then; cjam: a self holds a crate back on a belt;
// nudge: one self shoves another; brake: a self on a running belt is held in place by a crate or a self behind it;
// back: a past self is somewhere else than the first time; cour (with COUR=1; then goos means the same): a past self takes a battery
// out of a socket that the last of you put there. NOBST=1 changes a rule instead: a battery on the floor no longer stops a crate.
// Compared with ../engine.js on 40,000 random games with these machines. mine.cpp looks for rooms that need a trick.
//   g++ -O3 -march=native -std=c++17 -pthread -o /tmp/play tools/play-search.cpp && /tmp/play 3 < map.txt     (most selves)
// TORCH=1 looks for timelines where a past self gets out instead of the last of you, who goes back into the portal they came
// out of with the same hands (Old Man Jinnkins).
// On by itself for a level with a Y; TORCH=0 then looks for a way out for you.
// WANT=E12 looks for a timeline of another shape: where each self ends up, first self first. E: the exit, 1 / 2: into the portal that
// the second / third self came out of. So 12E is the ordinary chain, E12 two loops of one, E21 a loop of two, 1E2 and 21E a trip and a loop.
// SUPER=1 looks at the finished timeline only: far quicker with three selves, and "none" is still a proof, but what it
// finds may not be playable. FROM=3 skips fewer selves. GOO tries other rules for used portals, see below.
#include <bits/stdc++.h>
using namespace std; typedef unsigned long long u64; typedef signed char i8;
const int MT=127, INF=99;
enum{FL,WA,DO,PO,GO,SO,BE,PL,CE,CR};
bool TORCH=getenv("TORCH")&&*getenv("TORCH")!='0'; // the last of you doesn't get out: a past self does, and the last goes back into the portal they came out of
string WANT=getenv("WANT")?getenv("WANT"):""; // the shape of the finished timeline, see the top
struct Lv{int w,h,n; int nx=0;int kind[MT],col[MT],bd[MT],id[MT],NB[MT][4]; int st=-1,goal=-1; vector<int>P,sock,plate,fb,fbq,cell,cellT; vector<int> sq; int nc=0; int cr[4]; int maxT=-1; string err;};
struct W{i8 pos[3],b[3],s[3],via[3]; i8 cr[4]; i8 pw[5]; i8 fl; i8 sealed; i8 dead; i8 open; i8 held; unsigned char br; unsigned char ow; unsigned short tk;}; // 30 bytes. held, only used with HOLD: 2 bits per self for the plate color it holds or held the doors open with, 64: somebody used that
inline bool operator==(const W&a,const W&b){return !memcmp(&a,&b,sizeof(W));}
const int opp[]={1,0,3,2,9};
string flat(string r){const char*A[]={"↑","↓","←","→","⇑","⇓","⇐","⇒"};if(r.size()&&r[0]=='@'){size_t p;while((p=r.find("∞"))!=string::npos)r.replace(p,3,"I");return r;}for(int i=0;i<8;i++){size_t p;while((p=r.find(A[i]))!=string::npos)r.replace(p,strlen(A[i]),string(1,char('1'+i)));}return r;}
string arrows(char c){const char*A[]={"↑","↓","←","→","⇑","⇓","⇐","⇒"};return c>='1'&&c<='8'?string(A[c-'1']):string(1,c);}
bool parse(vector<string> R,Lv&L){for(auto&r:R)r=flat(r);L=Lv();vector<int>nums;vector<string>G;for(auto&r:R){if(r[0]=='@'){stringstream ss(r.substr(1));string q;while(ss>>q)nums.push_back(isdigit(q[0])?atoi(q.c_str()):INF);}else G.push_back(r);}
 L.h=G.size();L.w=G[0].size();L.n=L.w*L.h;if(L.n>=MT){L.err="big";return 0;}size_t ni=0;auto num=[&](int d){return ni<nums.size()?nums[ni++]:d;};
 for(int i=0;i<L.n;i++){char c=G[i/L.w][i%L.w];int&k=L.kind[i];k=FL;L.col[i]=-1;L.bd[i]=-1;L.id[i]=-1;auto f=[&](const char*s){const char*p=strchr(s,c);return p&&*p?int(p-s):-1;};int q;
  if(c=='#')k=WA;else if(c=='S')L.st=i;else if(c=='G'||c=='Y'){k=GO;L.goal=i;if(c=='Y'&&!getenv("TORCH"))TORCH=1;}
  else if((q=f("PTUVW"))>=0){k=PO;L.col[i]=q-1;L.id[i]=L.P.size();L.P.push_back(i);}
  else if((q=f("DEF"))>=0){k=DO;L.col[i]=q;}else if((q=f("pq"))>=0){k=PL;L.col[i]=q;L.plate.push_back(i);}
  else if(c=='C'){k=PL;L.col[i]=0;L.plate.push_back(i);L.cr[L.nc++]=i;}
  else if((q=f("str"))>=0){k=SO;L.col[i]=q;L.id[i]=L.sock.size();L.sock.push_back(i);L.sq.push_back(0);}
  else if((q=f("AB"))>=0){k=SO;L.col[i]=q;L.id[i]=L.sock.size();L.sock.push_back(i);L.sq.push_back(num(INF));}
  else if((q=f("^v<>"))>=0){k=BE;L.bd[i]=q;}else if((q=f("12345678"))>=0){k=BE;L.bd[i]=q%4;L.col[i]=q/4;}else if(c=='x'){k=CR;if(L.nx>=8){L.err="x";return 0;}L.id[i]=L.nx++;}else if(c=='w')k=WA;else if(c=='u'){k=CE;L.cell.push_back(num(8));L.maxT=max(L.maxT,L.cell.back());}
  else if(c=='b'){L.fb.push_back(i);L.fbq.push_back(num(4));}else if(c=='c')L.cr[L.nc++]=i;}
 if(L.sock.size()>5||L.nc>4||L.st<0||L.goal<0){L.err="bad";return 0;}
 int dx[]={0,0,-1,1},dy[]={-1,1,0,0};for(int i=0;i<L.n;i++)for(int d=0;d<4;d++){int x=i%L.w+dx[d],y=i/L.w+dy[d];L.NB[i][d]=x<0||y<0||x>=L.w||y>=L.h?-1:y*L.w+x;}return 1;}
const string HOLD=getenv("HOLD")?getenv("HOLD"):""; const bool MUST=HOLD=="must",NEVER=HOLD=="never";
const string POWER=getenv("POWER")?getenv("POWER"):""; const bool PMUST=POWER=="must",PNEVER=POWER=="never";
int GOO=getenv("GOO")?atoi(getenv("GOO")):3; // 3: the game's rules: open to anyone until used, then a plain one can be walked over and a powered one blocks; 2: every one can be walked over; 1: every one blocks; 0: a past self's portal is a wall from t=0
bool NOBST=getenv("NOBST"),COUR=getenv("COUR"),PIT2=getenv("PIT2"); int NEVERM=0,MUSTM=0; // tricks: bits of W::tk
enum{T_GOOC=1,T_PIT=2,T_HANDS=4,T_CARRY=8,T_RIDE=16,T_CJAM=32,T_BACK=64,T_GOOS=128,T_COUR=128,T_NUDGE=256,T_BRAKE=512};
struct Sim{const Lv&L;int N;int own[6];Sim(const Lv&l,int n):L(l),N(n){fill(own,own+6,-1);}
 bool here(const W&a,int k)const{return !a.s[k]&&!(a.dead>>k&1);}
 int occ(const W&a,int i)const{for(int k=0;k<N;k++)if(a.pos[k]==i&&here(a,k))return k;return -1;}
 int crat(const W&a,int i)const{for(int k=0;k<L.nc;k++)if(a.cr[k]==i)return k;return -1;}
 int fbat(const W&a,int i)const{for(size_t j=0;j<L.fb.size();j++)if(L.fb[j]==i&&(a.fl>>j&1))return j;return -1;}
 int doors(const W&a,int t)const{int o=8;for(int c=0;c<3;c++){int n=0,g=0;for(size_t j=0;j<L.sock.size();j++)if(L.col[L.sock[j]]==c){n++;g+=a.pw[j]>0;}if(c==2)for(int q:L.cell){n++;g+=q>t;}
   int m=0,q=0;for(int i:L.plate)if(L.col[i]==c){m++;q+=crat(a,i)>=0||occ(a,i)>=0;}if((n&&n==g)||(m&&m==q))o|=1<<c;}return o;}
 bool blocked(const W&a,int i,int who)const{int k=L.kind[i];return k==WA||k==CE||(k==DO&&!(a.open>>L.col[i]&1))||(k==PO&&((a.sealed>>L.id[i]&1)?GOO<2||(GOO==3&&L.col[i]>=0):((!GOO&&own[L.id[i]]>=0&&own[L.id[i]]!=who)||(L.col[i]>=0&&!(a.open>>L.col[i]&1)))));}
 bool pit(const W&a,int i)const{return i>=0&&L.kind[i]==CR&&(a.br>>L.id[i]&1);}
 void drop(W&a)const{for(int k=0;k<N;k++)if(here(a,k)&&pit(a,a.pos[k]))a.dead|=1<<k;for(int c=0;c<L.nc;c++)if(pit(a,a.cr[c])){a.cr[c]=-1;int g=0;for(int z=0;z<L.nc;z++)g+=a.cr[z]<0;if(!PIT2||g>1)a.tk|=T_PIT;}}
 void enter(W&a,int k)const{int p=a.pos[k];if(L.kind[p]==SO&&a.pw[L.id[p]]&&a.b[k])a.tk|=T_HANDS;if(!COUR&&L.kind[p]==PO&&(a.sealed>>L.id[p]&1))a.tk|=T_GOOS;
  if(PMUST||PNEVER){int c=L.col[p]+1;if(L.kind[p]==DO&&k==N-1&&(a.held>>2*k&3)==c)a.held|=64;
   if(L.kind[p]==SO&&!a.pw[L.id[p]]&&a.b[k]){for(int z=0;z<N;z++)if((a.held>>2*z&3)==c)a.held&=~(3<<2*z);a.held|=c<<2*k;}}
  if(!a.b[k]){int j=fbat(a,p);if(j>=0){a.b[k]=L.fbq[j];a.fl&=~(1<<j);}}
  if(L.kind[p]==SO){int j=L.id[p];if(!a.pw[j]&&a.b[k]){a.pw[j]=a.b[k];a.b[k]=0;if(COUR&&k==N-1)a.ow|=1<<j;}else if(a.pw[j]&&!a.b[k]){if(COUR&&(a.ow>>j&1)){a.ow&=~(1<<j);if(k<N-1)a.tk|=T_COUR;}a.b[k]=a.pw[j];a.pw[j]=0;}}
  if(L.kind[p]==PO){int q=L.id[p];if(!(a.sealed>>q&1)&&(GOO||own[q]<0||own[q]==k)){a.s[k]=1;a.via[k]=q;a.sealed|=1<<q;}}else if(L.kind[p]==GO)a.s[k]=2;}
 bool fits(const W&a,int i,bool rider)const{int k=L.kind[i];if(!(k==FL||k==BE||k==PL||k==CR||(k==PO&&(a.sealed>>L.id[i]&1)&&(GOO==2||(GOO==3&&L.col[i]<0))))||i==L.st||(!NOBST&&fbat(a,i)>=0))return 0;return rider||(crat(a,i)<0&&occ(a,i)<0);}
 void step(W&a,const i8*act,int on)const{int s0[7],s1[7];auto see=[&](int*q){for(int k=0;k<3;k++)q[k]=k<N&&here(a,k)&&L.kind[a.pos[k]]==CR?a.pos[k]:-1;for(int c=0;c<4;c++)q[3+c]=c<L.nc&&a.cr[c]>=0&&L.kind[a.cr[c]]==CR?a.cr[c]:-1;};if(L.nx)see(s0);auto runs=[&](int i){return i>=0&&L.kind[i]==BE&&(L.col[i]<0||(on>>L.col[i]&1));};
  for(size_t j=0;j<L.sock.size();j++)if(a.pw[j]>0&&a.pw[j]!=INF)a.pw[j]--;
  int belt[3]={-1,-1,-1};bool wall[3]={0,0,0};
  {int id[8],ps[8],n=0;for(int k=0;k<N;k++)if(here(a,k)&&runs(a.pos[k])){id[n]=k;ps[n++]=a.pos[k];}for(int c=0;c<L.nc;c++)if(runs(a.cr[c])){id[n]=3+c;ps[n++]=a.cr[c];}
   if(n){bool al[8],kill[8]={};int ds[8];for(int i=0;i<n;i++){al[i]=1;ds[i]=L.NB[ps[i]][L.bd[ps[i]]];}
    for(int i=0;i<n;i++)for(int j=0;j<n;j++)if(i!=j&&ds[i]==ds[j])kill[i]=1;for(int i=0;i<n;i++)if(kill[i])al[i]=0;
    auto riderAt=[&](int t){for(int i=0;i<n;i++)if(al[i]&&ps[i]==t)return true;return false;};
    bool any=1;while(any){bool pr=0;any=0;for(int i=0;i<n;i++)if(al[i]){int to=ds[i];bool ok=1;if(id[i]<3){belt[id[i]]=L.bd[ps[i]];if(blocked(a,to,id[i])){ok=0;wall[id[i]]=1;}}else if(!fits(a,to,1))ok=0;
      if(ok&&(occ(a,to)>=0||crat(a,to)>=0)){if(riderAt(to)){any=1;continue;}ok=0;if(id[i]>=3&&occ(a,to)>=0)a.tk|=T_CJAM;if(id[i]<3)a.tk|=T_BRAKE;}
      if(ok){if(id[i]<3){a.pos[id[i]]=to;enter(a,id[i]);}else{a.cr[id[i]-3]=to;if(L.kind[to]==PO)a.tk|=T_GOOC;}}al[i]=0;pr=1;}if(!pr)break;}}}
  if(L.nx){drop(a);see(s1);}
  bool pd[3]={0,0,0};for(int k=0;k<N;k++)if(here(a,k)&&act[k]!=4&&!(wall[k]&&belt[k]==opp[act[k]]))pd[k]=1;
  {int cl[6],who[6],n=0;for(int k=0;k<N;k++)if(pd[k]){int to=L.NB[a.pos[k]][act[k]];cl[n]=to;who[n++]=k;int o=occ(a,to);if(crat(a,to)>=0||(o>=0&&!pd[o])){int by=L.NB[to][act[k]];if(by>=0){cl[n]=by;who[n++]=k;}}}
   bool kl[3]={};for(int i=0;i<n;i++)for(int j=0;j<n;j++)if(who[i]!=who[j]&&cl[i]==cl[j])kl[who[i]]=1;for(int k=0;k<N;k++)if(kl[k])pd[k]=0;}
  auto tr=[&](int k){int to=L.NB[a.pos[k]][act[k]];if(blocked(a,to,k))return 0;int o=occ(a,to),bx=crat(a,to),by=L.NB[to][act[k]];auto lv=[&](int q){return q>=0&&q!=k&&pd[q];};
   if(bx>=0){if(by<0)return 0;if(!fits(a,by,0))return lv(occ(a,by))?2:0;a.cr[bx]=by;if(L.kind[by]==PO)a.tk|=T_GOOC;}
   else if(o>=0){if(lv(o))return 2;if(by<0||blocked(a,by,o)||crat(a,by)>=0)return 0;int o2=occ(a,by);if(o2>=0)return lv(o2)?2:0;a.pos[o]=by;a.tk|=T_NUDGE;enter(a,o);}
   a.pos[k]=to;enter(a,k);return 1;};
  while(pd[0]||pd[1]||pd[2]){bool pr=0;bool was[3]={pd[0],pd[1],pd[2]};for(int k=0;k<N;k++)if(was[k]&&pd[k]){if(tr(k)==2)continue;pd[k]=0;pr=1;}if(!pr)break;}
  if(L.nx){for(int*q:{s0,s1})for(int j=0;j<7;j++)if(q[j]>=0&&(j<3?a.pos[j]:a.cr[j-3])!=q[j])a.br|=1<<L.id[q[j]];drop(a);}}
 void turn(W&a,const i8*act,int t)const{W base=a;step(a,act,base.open);int op=doors(a,t+1)&~base.open;
  while(op){W b=base;b.open|=op;step(b,act,base.open);int e=doors(b,t+1);if((e&op)==op){a=b;break;}op&=e;}
  a.open=doors(a,t+1);if(PMUST||PNEVER)for(int k=0;k<N;k++){int h=a.held>>2*k&3;if(h&&!(a.open>>(h-1)&1))a.held&=~(3<<2*k);if(PNEVER&&(a.held&64))a.dead|=1;}
  if(MUST||NEVER)for(int k=0;k<N;k++){int q=a.pos[k],h=a.held>>2*k&3;auto set=[&](int x){a.held=(a.held&~(3<<2*k))|(x<<2*k);};
   if(h&&!(a.open>>(h-1)&1))set(h=0);
   if(here(base,k)&&L.kind[q]==DO&&q!=base.pos[k]&&h==L.col[q]+1){if(NEVER)a.dead|=1<<k;else a.held|=64;}
   if(here(a,k)&&L.kind[q]==PL)set(L.col[q]+1);}
  for(int k=0;k<N;k++)if(here(a,k)){int p=a.pos[k];if(L.kind[p]==DO&&!(a.open>>L.col[p]&1))a.dead|=1<<k;}
  // a powered portal that closes crushes whoever is just going in: they never went
  for(int k=0;k<N;k++)if(!(a.dead>>k&1)&&(!a.s[k]||(a.s[k]==1&&!base.s[k]))){int p=a.pos[k];if(L.kind[p]==PO&&L.col[p]>=0&&(base.open>>L.col[p]&1)&&!(a.open>>L.col[p]&1)){if(a.s[k]){a.s[k]=0;a.sealed&=~(1<<a.via[k]);a.via[k]=0;}a.dead|=1<<k;}}}
 // tidy: forget what no longer matters, so equal situations look equal
 void tidy(W&a)const{for(int k=0;k<N;k++)if(a.s[k]){a.pos[k]=0;}sort(a.cr,a.cr+L.nc);}
 W init(const vector<int>&o,const vector<int>&bm)const{W a;memset(&a,0,sizeof a);a.fl=(1<<L.fb.size())-1;a.pos[0]=L.st;for(int k=1;k<N;k++){a.pos[k]=L.P[o[k-1]];a.b[k]=bm[k-1];}for(int c=0;c<L.nc;c++)a.cr[c]=L.cr[c];for(size_t j=0;j<L.sock.size();j++)a.pw[j]=L.sq[j];a.open=doors(a,0);return a;}
};
#include <thread>
int THREADS=1; bool SUPER=0; // SUPER: only the last world, so also timelines you couldn't get to by playing
struct Res{bool ok=0,found=0,capped=0;int turns=0;size_t states=0;vector<string>tape;vector<int>o,bm;};
// does it work when you play it, one stretch after the other?
bool playable(const Lv&L,const Res&r){const char*D="UDLRW";int N=r.tape.size();for(int n=1;n<N;n++){Sim s(L,n);for(int k=0;k<n-1;k++)s.own[r.o[k]]=k;W a=s.init(r.o,r.bm);for(int t=0;t<r.turns+5;t++){bool all=1;for(int k=0;k<n;k++)all&=a.s[k]!=0;if(all)break;i8 A[3]={4,4,4};for(int k=0;k<n;k++)if(t<(int)r.tape[k].size())A[k]=strchr(D,r.tape[k][t])-D;s.turn(a,A,t);if(a.dead)return 0;}
 // and going in has to end its tape: anything it pressed after that would have been the next self's
 {int need=r.tape[n-1].size(),t=0;W c=s.init(r.o,r.bm);for(;t<need&&!c.s[n-1];t++){i8 A[3]={4,4,4};for(int k=0;k<n;k++)if(t<(int)r.tape[k].size())A[k]=strchr(D,r.tape[k][t])-D;s.turn(c,A,t);}if(!c.s[n-1]||t!=need)return 0;}
 for(int k=0;k<n;k++)if(a.s[k]!=1||a.via[k]!=r.o[k]||a.b[k]!=r.bm[k])return 0;}return 1;}
bool KEEPTK=0;
const char AN[]="UDLRW";
// playable timelines: worlds 1..N run side by side, self j pressing the same in all of them
Res play(const Lv&L,int N,size_t cap,int maxTurns=60){Res R;vector<int>vals{0};{set<int>v;for(int q:L.fbq)for(int x=(q==INF?INF:1);x<=q;x++)v.insert(x);for(int q:L.sq)if(q)for(int x=(q==INF?INF:1);x<=q;x++)v.insert(x);for(int x:v)vals.push_back(x);}
 vector<pair<vector<int>,vector<int>>>G;int np=L.P.size();if(np<N-1)return R;
 vector<int>o(N-1),b(N-1);function<void(int)>rec=[&](int i){if(i==N-1){G.push_back({o,b});return;}for(int p=0;p<np;p++){bool u=0;for(int j=0;j<i;j++)u|=o[j]==p;if(u)continue;for(int v:vals){o[i]=p;b[i]=v;rec(i+1);}}};rec(0);
 struct St{W w[3];unsigned par;unsigned char ac;};size_t WB=sizeof(W)*N;Res best;best.turns=1<<30;
 int only=getenv("ORD")&&*getenv("ORD")?atoi(getenv("ORD")):-1,gi=0;for(auto&[oo,bb]:G){if(N==3&&only>=0&&gi++!=only)continue;vector<Sim>sm;for(int n=1;n<=N;n++){sm.emplace_back(L,n);for(int k=0;k<n-1;k++)sm.back().own[oo[k]]=k;}
  vector<St>Q;St s0;memset(&s0,0,sizeof s0);for(int n=0;n<N;n++)s0.w[n]=sm[n].init(oo,bb);Q.push_back(s0);
  auto H=[&](const St&s,int t){u64 h=1469598103934665603ull^(u64)min(t,L.maxT+1)*0x9E3779B97F4A7C15ull;const unsigned char*p=(const unsigned char*)s.w;size_t n=WB;while(n>=8){u64 x;memcpy(&x,p,8);h=(h^x)*0xff51afd7ed558ccdull;h^=h>>32;p+=8;n-=8;}u64 x=0;memcpy(&x,p,n);h=(h^x)*0xc4ceb9fe1a85ec53ull;h^=h>>29;return h;};
  unordered_set<u64>seen;seen.reserve(1<<16);seen.insert(H(s0,0));size_t lo=0;long fin=-1;int t=0;
  for(;t<maxTurns&&(t<best.turns||(SUPER&&!best.ok))&&fin<0&&lo<Q.size();t++){size_t hi=Q.size();
   auto expand=[&](size_t from,size_t to,vector<pair<u64,St>>&out,vector<char>&dn){for(size_t q=from;q<to;q++){const St&s0=Q[q];int na[3];for(int j=0;j<3;j++)na[j]=j<N&&!s0.w[SUPER?N-1:j].s[j]?5:1;
     // world n only depends on what selves 0..n press, so each is worked out once
     auto one=[&](St&s,int n,const i8*A,bool&done){if(SUPER&&n<N-1)return true;W&w=s.w[n];const W pw0=s0.w[n];const W*po=s0.w;bool all=1;for(int k=0;k<=n;k++)all&=w.s[k]!=0;if(all)return true;sm[n].turn(w,A,t);if(w.dead)return false;
      for(int k=0;k<=n;k++){if(WANT.size()&&n==N-1&&N==(int)WANT.size()){if(!w.s[k])done=0;else if((w.s[k]==2)!=(WANT[k]=='E'))return false;else if(w.s[k]==1){int j=WANT[k]-'1';if(w.via[k]!=oo[j]||w.b[k]!=bb[j])return false;}}
       else if(TORCH&&n==N-1&&N>1){if(!w.s[k])done=0;else if(w.s[k]==2){if(k==n)return false;for(int z=0;z<n;z++)if(z!=k&&w.s[z]==2)return false;}else{int j=0;while(j<n&&oo[j]!=w.via[k])j++;if(j==n||w.b[k]!=bb[j])return false;}}
       else if(k==n&&n==N-1){if(w.s[k]==1)return false;if(!w.s[k])done=0;}else if(w.s[k]==2)return false;else if(w.s[k]==1){if(w.via[k]!=oo[k]||w.b[k]!=bb[k])return false;}else done=0;}
      if((MUST||PMUST)&&n==N-1){bool fin=1;for(int k=0;k<=n;k++)fin&=w.s[k]!=0;if(fin&&!(w.held&64))return false;}if(n==N-1){if(n>0)for(int k=0;k<n;k++)if(sm[n].here(w,k)&&!s.w[k].s[k]&&!SUPER){const W&o=s.w[k];if(w.b[k]&&!o.b[k])w.tk|=T_CARRY;if(w.pos[k]!=o.pos[k])w.tk|=T_BACK;
       int q=pw0.pos[k];if(!pw0.s[k]&&q==po[k].pos[k]&&L.kind[q]==BE&&L.col[q]>=0&&(pw0.open>>L.col[q]&1)&&!(po[k].open>>L.col[q]&1))w.tk|=T_RIDE;}
       if(w.tk&NEVERM)return false;if(MUSTM){bool fin=1;for(int k=0;k<=n;k++)fin&=w.s[k]!=0;if(fin&&(w.tk&MUSTM)!=MUSTM)return false;}if(!KEEPTK)w.tk&=MUSTM;}else w.tk=0;sm[n].tidy(w);return true;};
     for(int a0=0;a0<na[0];a0++){i8 A[3]={i8(na[0]==1?4:a0),4,4};St s=s0;bool d0=1;if(!one(s,0,A,d0))continue;
      if(N==1){s.par=q;s.ac=A[0]+5*4+25*4;out.push_back({H(s,t+1),s});dn.push_back(d0);continue;}
      for(int a1=0;a1<na[1];a1++){A[1]=na[1]==1?4:a1;St s1=s;bool d1=d0;s1.w[1]=s0.w[1];if(!one(s1,1,A,d1))continue;
       for(int a2=0;a2<(N>2?na[2]:1);a2++){A[2]=N<3||na[2]==1?4:a2;St s2=s1;bool d2=d1;if(N>2&&!one(s2,2,A,d2))continue;u64 h=H(s2,t+1);if(seen.count(h))continue;s2.par=q;s2.ac=A[0]+5*A[1]+25*A[2];out.push_back({h,s2});dn.push_back(d2);}}}}};
   for(size_t c0=lo;c0<hi&&fin<0;c0+=40000){size_t c1=min(hi,c0+40000);int T=c1-c0<800?1:THREADS;vector<vector<pair<u64,St>>>out(T);vector<vector<char>>dn(T);vector<thread>th;
    for(int i=1;i<T;i++)th.emplace_back([&,i]{expand(c0+(c1-c0)*i/T,c0+(c1-c0)*(i+1)/T,out[i],dn[i]);});expand(c0,c0+(c1-c0)/T,out[0],dn[0]);for(auto&x:th)x.join();
    for(int i=0;i<T&&fin<0;i++)for(size_t j=0;j<out[i].size();j++){if(!seen.insert(out[i][j].first).second)continue;Q.push_back(out[i][j].second);if(dn[i][j]){fin=Q.size()-1;break;}}
    if(Q.size()>cap){R.capped=1;break;}}
   if(getenv("V"))fprintf(stderr,"t%d %zu\n",t,Q.size());
   if(R.capped)break;lo=hi;}
  R.states+=Q.size();if(fin>=0&&(t<best.turns||(SUPER&&!best.ok))){Res keep=best;best.found=1;best.turns=t;best.o=oo;best.bm=bb;best.tape.assign(N,"");vector<long>v;for(long i=fin;i>0;i=Q[i].par)v.push_back(i);reverse(v.begin(),v.end());long pr=0;for(long i:v){int a=Q[i].ac;for(int j=0;j<N;j++){if(!Q[pr].w[SUPER?N-1:j].s[j])best.tape[j]+=AN[a%5];a/=5;}pr=i;}best.ok=!SUPER||playable(L,best);if(keep.ok&&!best.ok)best=keep;}
  if(R.capped)break;}
 best.states=R.states;best.capped=R.capped&&!best.found;if(!best.found)best.turns=0;return best;}
#ifndef LIB
int main(int c,char**v){auto mask=[](const char*e){int m=0;const char*N[]={"gooc","pit","hands","carry","ride","cjam","back","goos"};if(e&&strstr(e,"nudge"))m|=T_NUDGE;if(e&&strstr(e,"brake"))m|=T_BRAKE;if(e)for(int i=0;i<8;i++)if(strstr(e,N[i]))m|=1<<i;if(e&&strstr(e,"cour"))m|=T_COUR;return m;};NEVERM=mask(getenv("NEVER"));MUSTM=mask(getenv("MUST"));SUPER=getenv("SUPER");THREADS=getenv("TH")?atoi(getenv("TH")):3;int N=atoi(v[1]);size_t cap=c>2?atof(v[2]):3e7;string l;vector<string>R;while(getline(cin,l))if(l.size())R.push_back(l);Lv L;if(!parse(R,L)){puts(L.err.c_str());return 1;}
 for(int n=getenv("FROM")?atoi(getenv("FROM")):1;n<=N;n++){Res r=play(L,n,cap,90);printf("%d: %s turns %d states %zu",n,r.found?"SOLVED":r.capped?"capped":"none",r.turns,r.states);for(auto&s:r.tape)printf(" %s",s.c_str());puts("");if(r.found)break;}}

#endif
