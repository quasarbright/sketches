// Complete search of a level: every timeline three selves (or two) could make. Only for levels made of walls, belts,
// portals, doors, sockets and one battery that never runs out. Its rules are a port of ../engine.js; "fuzz" prints random
// games to compare with it.   g++ -O2 -o /tmp/search search.cpp && /tmp/search 3 < map.txt   (about a minute)
// "pre" only counts ways where green is already powered when the last self walks into the first door.
#include <bits/stdc++.h>
using namespace std; typedef unsigned long long u64;
int w,h; vector<char> T; int st,go; vector<int> P; vector<int> sock; int bat0;
int dx[]={0,0,-1,1,0},dy[]={-1,1,0,0,0},opp[]={1,0,3,2,9};
struct C{int pos;bool b;int s;/*0 here 1 gone 2 goal*/int via;bool dead;}; 
struct W{C c[3];int n;bool fl;bool pw[4];bool sealed[3];bool open[3];};
int dcol(char t){return t=='D'?0:t=='E'?1:t=='F'?2:-1;}
int scol(char t){return t=='s'?0:t=='t'?1:t=='r'?2:-1;}
int bdir(char t){return t=='^'?0:t=='v'?1:t=='<'?2:t=='>'?3:-1;}
int pidx(int i){for(int k=0;k<(int)P.size();k++)if(P[k]==i)return k;return -1;}
int occ(const W&a,int i){for(int k=0;k<a.n;k++)if(a.c[k].pos==i&&!a.c[k].s&&!a.c[k].dead)return k;return -1;}
void doors(const W&a,bool*o){for(int c=0;c<3;c++){int n=0,g=0;for(size_t j=0;j<sock.size();j++)if(scol(T[sock[j]])==c){n++;g+=a.pw[j];}o[c]=n&&n==g;}}
bool blocked(const W&a,int i){char t=T[i];if(t=='#')return 1;int d=dcol(t);if(d>=0&&!a.open[d])return 1;if(t=='P'&&a.sealed[pidx(i)])return 1;return 0;}
void pick(W&a,int k){C&c=a.c[k];if(a.fl&&c.pos==bat0&&!c.b){c.b=1;a.fl=0;}
 if(scol(T[c.pos])>=0){int j=find(sock.begin(),sock.end(),c.pos)-sock.begin();if(!a.pw[j]&&c.b){a.pw[j]=1;c.b=0;}else if(a.pw[j]&&!c.b){a.pw[j]=0;c.b=1;}}}
void enter(W&a,int k){pick(a,k);C&c=a.c[k];if(T[c.pos]=='P'){int p=pidx(c.pos);if(!a.sealed[p]){c.s=1;c.via=p;a.sealed[p]=1;}}else if(T[c.pos]=='G'&&c.s!=2)c.s=2;}
int nb(int i,int d){int x=i%w+dx[d],y=i/w+dy[d];return x<0||y<0||x>=w||y>=h?-1:y*w+x;}
void step(W&a,const int*act){
 int belt[3]={-1,-1,-1};bool wall[3]={0,0,0};
 {vector<int>pend;map<int,vector<int>>cl;for(int k=0;k<a.n;k++)if(!a.c[k].s&&bdir(T[a.c[k].pos])>=0){pend.push_back(k);cl[nb(a.c[k].pos,bdir(T[a.c[k].pos]))].push_back(k);}
  map<int,int> dst;for(int k:pend)dst[k]=bdir(T[a.c[k].pos]);
  for(auto&q:cl)if(q.second.size()>1)for(int k:q.second)pend.erase(remove(pend.begin(),pend.end(),k),pend.end());
  while(pend.size()){bool pr=0;for(int k:vector<int>(pend)){int d=dst[k],to=nb(a.c[k].pos,d);belt[k]=d;bool ok=1;if(to<0||blocked(a,to)){ok=0;wall[k]=1;}
    if(ok){int o=occ(a,to);if(o>=0){if(count(pend.begin(),pend.end(),o))continue;ok=0;}}
    if(ok){a.c[k].pos=to;enter(a,k);}pend.erase(find(pend.begin(),pend.end(),k));pr=1;}
   if(!pr)break;}}
 vector<int>pend;for(int k=0;k<a.n;k++){if(a.c[k].s||act[k]==4)continue;if(wall[k]&&belt[k]==opp[act[k]])continue;pend.push_back(k);}
 auto in=[&](int k){return count(pend.begin(),pend.end(),k)>0;};
 map<int,vector<int>>cl;for(int k:pend){int to=nb(a.c[k].pos,act[k]);if(to<0)continue;cl[to].push_back(k);int o=occ(a,to),by=nb(to,act[k]);if(by>=0&&o>=0&&!in(o))cl[by].push_back(k);}
 for(auto&q:cl){set<int>u(q.second.begin(),q.second.end());if(u.size()>1)for(int k:u)pend.erase(remove(pend.begin(),pend.end(),k),pend.end());}
 auto tr=[&](int k){int to=nb(a.c[k].pos,act[k]);if(to<0||blocked(a,to))return 0;int o=occ(a,to);auto lv=[&](int q){return q>=0&&q!=k&&in(q);};
  if(o>=0){if(lv(o))return 2;int by=nb(to,act[k]);if(by<0||blocked(a,by))return 0;int o2=occ(a,by);if(o2>=0)return lv(o2)?2:0;a.c[o].pos=by;enter(a,o);}
  a.c[k].pos=to;enter(a,k);return 1;};
 while(pend.size()){bool pr=0;for(int k:vector<int>(pend)){if(!in(k))continue;if(tr(k)==2)continue;pend.erase(find(pend.begin(),pend.end(),k));pr=1;}if(!pr)break;}
}
void turn(W&a,const int*act){W base=a;step(a,act);bool d[3],op[3];doors(a,d);for(int i=0;i<3;i++)op[i]=d[i]&&!base.open[i];
 while(op[0]||op[1]||op[2]){W b=base;for(int i=0;i<3;i++)b.open[i]|=op[i];step(b,act);bool e[3];doors(b,e);bool ok=1;for(int i=0;i<3;i++)if(op[i]&&!e[i])ok=0;if(ok){a=b;break;}for(int i=0;i<3;i++)op[i]=op[i]&&e[i];}
 doors(a,a.open);for(int k=0;k<a.n;k++)if(!a.c[k].s){int q=dcol(T[a.c[k].pos]);if(q>=0&&!a.open[q])a.c[k].dead=1;}}
u64 key(const W&a,int ex){u64 r=ex;for(int k=0;k<a.n;k++){r=r*128+(a.c[k].s?120+a.c[k].s:a.c[k].pos);r=r*2+(a.c[k].s?0:a.c[k].b);}r=r*2+a.fl;for(int j=0;j<4;j++)r=r*2+a.pw[j];return r;}
int main(int argc,char**argv){int N=atoi(argv[1]);string mode=argc>2?argv[2]:"";string l;vector<string>R;while(getline(cin,l)&&l.size())if(l[0]!='@')R.push_back(l);
 h=R.size();w=R[0].size();bat0=-1;for(auto&r:R)for(char c:r){int i=T.size();T.push_back(c);if(c=='S')st=i;if(c=='P')P.push_back(i);if(scol(c)>=0)sock.push_back(i);if(c=='b')bat0=i;}
 if(w*h>119)abort();
 if(mode=="fuzz"){ // deterministic random run, printed for comparing with engine.js
  mt19937 g(1);for(int run=0;run<400;run++){W a{};a.n=3;a.fl=1;a.c[0]={st,0,0,-1,0};a.c[1]={P[1],1,0,-1,0};a.c[2]={P[0],1,0,-1,0};a.c[1].b=g()%2;a.c[2].b=g()%2;
   printf("R %d %d\n",(int)a.c[1].b,(int)a.c[2].b);doors(a,a.open);int hold[3]={0,0,0},A[3]={4,4,4};
   for(int t=0;t<120;t++){for(int k=0;k<3;k++){if(g()%3==0)A[k]=g()%5;}bool any=0;for(int k=0;k<3;k++)any|=!a.c[k].s;if(!any)break;turn(a,A);
    printf("%d%d%d",A[0],A[1],A[2]);bool dd=0;for(int k=0;k<3;k++){printf(" %d,%d,%d,%d",a.c[k].pos,(int)a.c[k].b,a.c[k].s,(int)a.c[k].dead);dd|=a.c[k].dead;}printf(" %d",(int)a.fl);for(size_t j=0;j<sock.size();j++)printf("%d",(int)a.pw[j]);puts("");if(dd)break;}}
  return 0;}
 const char*AN[]={"up","down","left","right","wait"};
 vector<vector<int>>ords;vector<int>pm(P.size());iota(pm.begin(),pm.end(),0);set<vector<int>>so;do{so.insert(vector<int>(pm.begin(),pm.begin()+N-1));}while(next_permutation(pm.begin(),pm.end()));
 int best=1e9;
 for(auto&o:so)for(int bm=0;bm<(1<<(N-1));bm++){
  W a{};a.n=N;a.fl=bat0>=0;a.c[0]={st,0,0,-1,0};for(int k=1;k<N;k++)a.c[k]={P[o[k-1]],bool(bm>>(k-1)&1),0,-1,0};doors(a,a.open);
  vector<W>S{a};vector<int>par{-1},ac{0},ex{0};unordered_set<u64>seen{key(a,0)};size_t head=0,lay=1;int t=0,fin=-1;
  for(;head<S.size()&&fin<0;head++){if(head==lay){t++;lay=S.size();}
   int tot=1;for(int k=0;k<N;k++)if(!S[head].c[k].s)tot*=5;
   for(int n=0;n<tot&&fin<0;n++){W b=S[head];int A[3]={4,4,4},x=n,e=ex[head];for(int k=0;k<N;k++)if(!b.c[k].s){A[k]=x%5;x/=5;}
    int p0=b.c[N-1].pos;turn(b,A);bool bad=0,done=1;for(int k=0;k<N;k++){C&c=b.c[k];if(c.dead){bad=1;break;}if(k<N-1){if(c.s==2)bad=1;if(c.s==1){if(c.via!=o[k]||c.b!=bool(bm>>k&1))bad=1;}else done=0;}else{if(c.s==1)bad=1;if(c.s!=2)done=0;}}
    if(bad)continue;
    if(mode=="nowait"&&dcol(T[p0])>=0&&!b.c[N-1].s&&b.c[N-1].pos==p0)continue; // last self never stands still in a doorway
    {int z=b.c[N-1].pos;if(mode=="pre"&&dcol(T[p0])<0&&dcol(T[z])==0&&!b.c[N-1].s){bool r=0;for(size_t j=0;j<sock.size();j++)if(T[sock[j]]=='r')r=S[head].pw[j];if(!r)continue;}}
    u64 q=key(b,e);if(!seen.insert(q).second)continue;S.push_back(b);par.push_back(head);ac.push_back(A[0]+5*A[1]+25*A[2]);ex.push_back(e);if(done)fin=S.size()-1;}
   if(S.size()>30000000){puts("too big");break;}}
  printf("order");for(int q:o)printf(" %d",q);printf(" carry %d: %zu states, %s",bm,S.size(),fin<0?"none":"SOLVED");
  if(fin>=0){vector<int>v;for(int i=fin;i>0;i=par[i])v.push_back(i);reverse(v.begin(),v.end());printf(" in %zu",v.size());for(int k=0;k<N;k++){printf("\n  %d:",k);W*pr=&S[0];for(int i:v){if(!pr->c[k].s){int q=ac[i];for(int z=0;z<k;z++)q/=5;printf(" %s",AN[q%5]);}pr=&S[i];}}}
  puts("");fflush(stdout);}
}
