// Complete search for a way round the locker: every win two selves could really play, in a level made of walls, belts,
// one portal, plates, doors, sockets, one crate and one locker. It follows your first life as you played it alone (that's
// what gets you into the portal) next to the finished loop, where the older you is there too. The rules are a port of
// engine.js; "fuzz" prints random games to compare with it (test.mjs does).
//   g++ -O2 -o /tmp/search search.cpp && /tmp/search < map.txt          ways that skip the borrowed battery being paid back
//   /tmp/search all < map.txt                                           any way at all
//   /tmp/search paper < map.txt    the same as the first, without asking that you can get the loop started: a superset, and quick
#include <bits/stdc++.h>
using namespace std; typedef unsigned long long u64; typedef unsigned __int128 u128;
int w,h,st,PO,LK,crate0,S0;vector<char>T;vector<int>plates,sock;
const int dx[]={0,0,-1,1},dy[]={-1,1,0,0},opp[]={1,0,3,2};
struct C{int8_t pos;bool b;int8_t s;/*0 here 1 gone 2 goal 3 dead*/};
struct W{C c[2];int8_t n,crate,stock/*-1 empty, else who put it in*/,lent/*-1 nobody*/;bool used,owed,legit,sealed;uint8_t pw;bool open[2];};
int dcol(char t){return t=='D'?0:t=='E'?1:-1;} int scol(char t){return t=='s'?0:t=='t'?1:-1;} int pcol(char t){return t=='p'?0:t=='q'?1:-1;}
int bdir(char t){return t=='^'||t=='u'||t=='U'?0:t=='v'||t=='d'||t=='e'?1:t=='<'||t=='l'||t=='m'?2:t=='>'||t=='r'||t=='R'?3:-1;}
int bcol(char t){return t=='u'||t=='d'||t=='l'||t=='r'?0:t=='U'||t=='e'||t=='m'||t=='R'?1:-1;}
int occ(const W&a,int i){for(int k=0;k<a.n;k++)if(a.c[k].pos==i&&!a.c[k].s)return k;return -1;}
void doors(const W&a,bool*o){for(int c=0;c<2;c++){int n=0,g=0,m=0,q=0;for(size_t j=0;j<sock.size();j++)if(scol(T[sock[j]])==c){n++;g+=a.pw>>j&1;}for(int p:plates)if(pcol(T[p])==c){m++;q+=a.crate==p||occ(a,p)>=0;}o[c]=(n&&n==g)||(m&&m==q);}}
bool blocked(const W&a,int i,int k){char t=T[i];if(t=='#')return 1;int d=dcol(t);if(d>=0&&!a.open[d])return 1;return t=='P'&&(a.sealed||(a.n==2&&k!=0));}
void pick(W&a,int k){C&c=a.c[k];
 if(c.pos==LK&&!a.used){if(c.b){if(a.stock<0){a.stock=k;c.b=0;}}else if(a.stock!=k&&(a.stock>=0||a.lent<0||a.lent==k)){a.used=1;c.b=1;if(a.stock<0)a.owed=1;else if(k==0)a.legit=1;a.stock=-1;}}
 if(scol(T[c.pos])>=0){int j=find(sock.begin(),sock.end(),c.pos)-sock.begin();if(!(a.pw>>j&1)&&c.b){a.pw|=1<<j;c.b=0;}else if((a.pw>>j&1)&&!c.b){a.pw&=~(1<<j);c.b=1;}}}
void enter(W&a,int k){pick(a,k);C&c=a.c[k];if(T[c.pos]=='P'&&!blocked(a,c.pos,k)){c.s=1;a.sealed=1;}else if(T[c.pos]=='G')c.s=2;}
int nb(int i,int d){int x=i%w+dx[d],y=i/w+dy[d];return x<0||y<0||x>=w||y>=h?-1:y*w+x;}
bool soft(int i){return T[i]=='.'||T[i]=='S'||pcol(T[i])>=0||bdir(T[i])>=0;}
void step(W&a,const int*act,const bool*on){
 int belt[2]={-1,-1};bool wall[2]={0,0};
 // riders: 0,1 the selves, 2 the crate
 vector<int>pend;map<int,vector<int>>cl;int dst[3];
 auto pos=[&](int r)->int{return r==2?a.crate:a.c[r].pos;};
 for(int r=0;r<3;r++){if(r<2?(r>=a.n||a.c[r].s):a.crate<0)continue;char t=T[pos(r)];if(bdir(t)<0||(bcol(t)>=0&&!on[bcol(t)]))continue;dst[r]=bdir(t);pend.push_back(r);int d=nb(pos(r),dst[r]);if(d>=0)cl[d].push_back(r);}
 auto drop=[&](int r){pend.erase(remove(pend.begin(),pend.end(),r),pend.end());};auto in=[&](int r){return count(pend.begin(),pend.end(),r)>0;};
 for(auto&q:cl)if(q.second.size()>1)for(int r:q.second)drop(r);
 while(pend.size()){bool pr=0;for(int r:vector<int>(pend)){int to=nb(pos(r),dst[r]);bool ok=to>=0;
   if(r<2){belt[r]=dst[r];if(!ok||blocked(a,to,r)){ok=0;wall[r]=1;}}
   if(ok&&r==2)ok=soft(to)&&to!=st;
   if(ok){int o=occ(a,to);if(o>=0||a.crate==to){bool rid=0;for(int q:pend)if(pos(q)==to)rid=1;if(rid)continue;ok=0;}}
   if(ok){if(r<2){a.c[r].pos=to;enter(a,r);}else a.crate=to;}
   drop(r);pr=1;}if(!pr)break;}
 pend.clear();cl.clear();
 for(int k=0;k<a.n;k++){if(a.c[k].s||act[k]==4)continue;if(wall[k]&&belt[k]==opp[act[k]])continue;pend.push_back(k);}
 for(int k:pend){int to=nb(a.c[k].pos,act[k]);if(to<0)continue;cl[to].push_back(k);int o=occ(a,to),by=nb(to,act[k]);if(by>=0&&(a.crate==to||(o>=0&&!in(o))))cl[by].push_back(k);}
 {vector<vector<int>>v;for(auto&q:cl)v.push_back(q.second);for(auto&q:v){set<int>u(q.begin(),q.end());if(u.size()>1)for(int k:u)drop(k);}}
 auto lv=[&](int q,int k){return q>=0&&q!=k&&in(q);};
 auto tr=[&](int k){int to=nb(a.c[k].pos,act[k]);if(to<0||blocked(a,to,k))return 0;int o=occ(a,to),by=nb(to,act[k]);
  if(a.crate==to){if(by<0)return 0;if(!(soft(by)&&by!=st&&occ(a,by)<0))return lv(occ(a,by),k)?2:0;a.crate=by;}
  else if(o>=0){if(lv(o,k))return 2;if(by<0||blocked(a,by,o)||a.crate==by)return 0;int o2=occ(a,by);if(o2>=0)return lv(o2,k)?2:0;a.c[o].pos=by;enter(a,o);}
  a.c[k].pos=to;enter(a,k);return 1;};
 while(pend.size()){bool pr=0;for(int k:vector<int>(pend)){if(tr(k)==2)continue;drop(k);pr=1;}if(!pr)break;}
}
void turn(W&a,const int*act){W base=a;step(a,act,base.open);bool d[2],op[2];doors(a,d);for(int i=0;i<2;i++)op[i]=d[i]&&!base.open[i];
 while(op[0]||op[1]){W b=base;for(int i=0;i<2;i++)b.open[i]|=op[i];step(b,act,base.open);bool e[2];doors(b,e);if((!op[0]||e[0])&&(!op[1]||e[1])){a=b;break;}for(int i=0;i<2;i++)op[i]=op[i]&&e[i];}
 doors(a,a.open);for(int k=0;k<a.n;k++)if(!a.c[k].s){int q=dcol(T[a.c[k].pos]);if(q>=0&&!a.open[q])a.c[k].s=3;}}
u64 key(const W&a){u64 r=0;for(int k=0;k<a.n;k++){r=r*130+(a.c[k].s?120+a.c[k].s:a.c[k].pos);r=r*2+(a.c[k].s==0||a.c[k].s==1?a.c[k].b:0);}
 r=r*128+(a.crate+1);r=r*4+(a.stock+1);r=r*2+a.used;r=r*2+a.owed;r=r*2+a.legit;r=r*4+a.pw;return r;}
W unkey(u64 r,int n,int lent){W a{};a.n=n;a.lent=lent;a.pw=r&3;r>>=2;a.legit=r&1;r>>=1;a.owed=r&1;r>>=1;a.used=r&1;r>>=1;a.stock=int(r&3)-1;r>>=2;a.crate=int(r&127)-1;r>>=7;
 for(int k=n-1;k>=0;k--){a.c[k].b=r&1;r>>=1;int p=r%130;r/=130;if(p>=120){a.c[k].s=p-120;a.c[k].pos=k?PO:PO;}else a.c[k].pos=p;}
 a.sealed=a.c[0].s==1;doors(a,a.open);return a;}
W start(int n,bool b,int lent){W a{};a.n=n;a.crate=crate0;a.stock=-1;a.lent=lent;a.c[0].pos=st;if(n==2){a.c[1].pos=PO;a.c[1].b=b;}doors(a,a.open);return a;}
const char*AN[]={"up","down","left","right","wait"};
struct K{u64 s,p,q;bool operator==(const K&o)const{return s==o.s&&p==o.p&&q==o.q;}};
struct H{size_t operator()(const K&k)const{u64 x=k.s*0x9E3779B97F4A7C15ull^(k.p+0x632BE59BD9B4E019ull)*0xC2B2AE3D27D4EB4Full^k.q*0x165667B19E3779F9ull;x^=x>>31;x*=0xBF58476D1CE4E5B9ull;return x^x>>29;}};
int main(int ac_,char**av){string mode=ac_>1?av[1]:"",l;vector<string>R;while(getline(cin,l)&&l.size())if(l[0]!='@')R.push_back(l);
 // powered belts arrive as letters, see test.mjs
 h=R.size();w=R[0].size();LK=crate0=PO=-1;for(auto&r:R)for(char c:r){int i=T.size();if(c=='S')st=i;if(c=='P')PO=i;if(c=='J')LK=i;if(c=='c'){crate0=i;c='.';}if(scol(c)>=0)sock.push_back(i);if(pcol(c)>=0)plates.push_back(i);T.push_back(c);}
 if(w*h>119)abort();
 if(mode=="fuzz"){mt19937 g(1);for(int run=0;run<600;run++){int b=g()%2,lent=int(g()%3)-1;W a=start(2,b,lent);printf("R %d %d\n",b,lent);int A[2]={4,4};
   for(int t=0;t<150;t++){for(int k=0;k<2;k++)if(g()%3)A[k]=g()%5;if(a.c[0].s&&a.c[1].s)break;turn(a,A);printf("%d%d",A[0],A[1]);for(int k=0;k<2;k++)printf(" %d,%d,%d",(int)a.c[k].pos,(int)a.c[k].b,(int)a.c[k].s);printf(" %d %d%d%d %d%d\n",(int)a.crate,a.stock>=0,a.used,a.owed,a.pw&1,a.pw>>1&1);if(a.c[0].s==3||a.c[1].s==3)break;}}return 0;}
 // carry: what your first life takes into the portal when you play it alone. If it's nothing, the older you first plays with
 // empty hands (q), and only the loop as it settles (p) has the battery. Without a battery in the loop there's no win.
 for(int carry=1;carry>=0;carry--)for(int lent=0;lent>=-1;lent--){bool paper=mode=="paper";if(paper?!carry:carry&&lent<0)continue;
  auto kk=[&](const W&s,const W&p,const W&q){return K{key(s),key(p),carry?0:key(q)};};
  vector<K>S;vector<int>par;vector<uint8_t>act;unordered_set<K,H>seen;
  {W s=start(1,0,-1);if(paper){s.c[0].s=1;}W p=start(2,1,lent),q=start(2,0,lent);S.push_back(kk(s,p,q));par.push_back(-1);act.push_back(0);seen.insert(S[0]);}
  long fin=-1;size_t lay=1;int t=0;bool big=0;
  for(size_t hd=0;hd<S.size()&&fin<0;hd++){if(hd==lay){lay=S.size();t++;}
   W s0=unkey(S[hd].s,1,-1),p0=unkey(S[hd].p,2,lent),q0=carry?W{}:unkey(S[hd].q,2,lent);
   // presses left? your first life's end when it goes in, the older you's when it gets to the exit in the game you play
   bool m0=paper?!p0.c[0].s:!s0.c[0].s,m1=carry?!p0.c[1].s:!q0.c[1].s;if(!m0&&!m1)continue;
   for(int n=0;n<(m0?5:1)*(m1?5:1)&&fin<0;n++){int A[2]={m0?n%5:4,m1?(m0?n/5:n):4};W s=s0,p=p0,q=q0;
    if(m0&&!paper){turn(s,A);if(s.c[0].s>1)continue;if(s.c[0].s==1&&(s.c[0].b!=carry||s.used!=(lent==0)))continue;}
    if(!(p.c[0].s&&p.c[1].s)){turn(p,A);if(p.owed||p.c[0].s>1||p.c[1].s==3||p.c[1].s==1||(p.c[0].s==1&&!p.c[0].b))continue;if(mode!="all"&&p.legit)continue;}
    if(!carry&&m1){turn(q,A);if(q.c[0].s>1||q.c[1].s==3||(q.c[0].s==1&&!q.c[0].b))continue;}
    K x=kk(s,p,q);if(!seen.insert(x).second)continue;S.push_back(x);par.push_back(hd);act.push_back(A[0]+5*A[1]);
    if(s.c[0].s==1&&p.c[0].s==1&&p.c[1].s==2&&(carry||q.c[1].s==2))fin=S.size()-1;}
   if(S.size()>90000000){big=1;break;}}
  printf("carry %d, %s: %zu states, %s",carry,paper?(lent?"on paper, not lent":"on paper"):lent?"locker not opened alone":"locker opened alone",S.size(),big?"TOO BIG":fin<0?"none":"FOUND");
  if(fin>=0){vector<long>v;for(long i=fin;i>0;i=par[i])v.push_back(i);reverse(v.begin(),v.end());printf(" in %zu",v.size());for(int k=0;k<2;k++){printf("\n  %d:",k);W a=unkey(S[0].s,1,-1);long pr=0;for(long i:v){W b=k||paper?unkey(carry?S[pr].p:S[pr].q,2,lent):unkey(S[pr].s,1,-1);if(!b.c[k].s)printf(" %s",AN[k?act[i]/5:act[i]%5]);pr=i;}}}
  puts("");fflush(stdout);}
}
