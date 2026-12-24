// Looks for small rooms that need a trick: random rooms, changed a little at a time, kept while they get better. Prints each
// one that can't be solved without the trick (or with one self fewer), with a score and a solution. Take what it finds as raw
// material: rebuild it by hand around its one idea, then prove the result with play-search.cpp.
//   g++ -O3 -march=native -std=c++17 -pthread -o /tmp/mine tools/mine.cpp
//   /tmp/mine <selves> <trick> <width> <height> "<one of each thing, like SGPcpD>" <seconds> <seed> ["@ line"] [most states]
// The tricks are play-search.cpp's, plus nobst: needs a battery on the floor to stop a crate. SEED="row/row/..." starts from a room.
#define LIB
#include "play-search.cpp"
#include <random>
// mine N trick(s mask) W H items secs seed   ; items: chars placed once each. wall density random
mt19937_64 rng;int RR(int n){return rng()%n;}
int main(int c,char**v){int N=atoi(v[1]),mask=0;{const char*NN[]={"gooc","pit","hands","carry","ride","cjam","back","goos","nobst"};for(int i=0;i<9;i++)if(strstr(v[2],NN[i]))mask|=1<<i;if(strstr(v[2],"cour")){mask|=128;COUR=1;}}int w=atoi(v[3]),h=atoi(v[4]);string items=flat(v[5]);double secs=atof(v[6]);rng.seed(atoi(v[7]));string at=c>8?v[8]:"";size_t cap=c>9?atof(v[9]):60000;THREADS=1;
 auto now=[]{return chrono::duration<double>(chrono::steady_clock::now().time_since_epoch()).count();};double t0=now();
 auto rows=[&](const string&g){vector<string>R;R.push_back(string(w+2,'#'));for(int y=0;y<h;y++)R.push_back("#"+g.substr(y*w,w)+"#");R.push_back(string(w+2,'#'));if(at.size())R.push_back(at);return R;};
 struct E{double s;Res r;};
 auto eval=[&](const string&g,bool full)->E{Lv L;E e;e.s=-1;if(!parse(rows(g),L))return e;NEVERM=MUSTM=0;NOBST=0;KEEPTK=0;Res r=play(L,N,cap,45);e.r=r;if(!r.ok)return e;e.s=0;
  for(int i=0;i<9;i++)if(mask>>i&1&&i<8){MUSTM=1<<i;Res q=play(L,N,cap*2,60);MUSTM=0;if(!q.ok){e.s=0;return e;}e.s+=max(0.05,0.5-0.03*(q.turns-r.turns));}
  bool all=1;for(int i=0;i<9;i++)if(mask>>i&1){Res q;if(i==8){NOBST=1;q=play(L,N,cap*3,60);NOBST=0;}else{NEVERM=1<<i;q=play(L,N,cap*3,60);NEVERM=0;}if(q.capped)return e;if(q.found){all=0;e.s+=min(.9,.05*(q.turns-r.turns));}else e.s+=1;}
  if(!all)return e;
  for(int n=1;n<N;n++){Res q=play(L,n,cap,45);if(q.found||q.capped){e.s+=q.capped?0:min(.9,.03*q.turns);return e;}}e.s+=1;
  int mv=0,wt=0;for(auto&t:r.tape){char pr=0;for(char ch:t){if(ch=='W')wt++;else mv++;}}
  auto rep=[&](char from,char to){string q=g;for(auto&ch:q)if(ch==from)ch=to;Lv M;if(!parse(rows(q),M))return true;Res z=play(M,N,cap*2,60);return !z.found&&!z.capped;};
  if(mask&2){if(rep('x','.'))e.s+=6;}
  {int need=0,all=0;for(size_t a=0;a<g.size();a++)if(strchr("cspqtrb><^v12345678xP",g[a])&&g[a]!='.'){string q=g;q[a]='.';if(g[a]=='b'&&at.size())continue;Lv M;if(!parse(rows(q),M))continue;Res z=play(M,N,cap,60);all++;if(!z.found)need++;}e.s-=1.5*(all-need);if(all==need)e.s+=1;for(char ch:items)if(strchr("sDEpqtc",ch)&&g.find(ch)==string::npos)e.s-=3;}
  int walls=0;for(char ch:g)walls+=ch=='#';e.s+=2+log2(r.states+1)*1.5+min(mv,30)*.35-wt*.4;return e;};
 set<string>out;while(now()-t0<secs){string g(w*h,'.');int dens=15+RR(45);for(auto&ch:g)if(RR(100)<dens)ch='#';vector<int>p(w*h);iota(p.begin(),p.end(),0);shuffle(p.begin(),p.end(),rng);for(size_t i=0;i<items.size();i++)g[p[i]]=items[i];
  if(const char*sd=getenv("SEED")){string z=flat(sd);string q;for(char ch:z)if(ch!='/')q+=ch;if((int)q.size()==w*h)g=q;}E e=eval(g,0);if(e.s<0&&RR(4))continue;int stale=0;while(stale<260&&now()-t0<secs){string q=g;int k=1+RR(3);for(int i=0;i<k;i++){int a=RR(w*h),b=RR(w*h);if(RR(3)==0)swap(q[a],q[b]);else if(q[a]=='#')q[a]='.';else if(q[a]=='.')q[a]='#';else{swap(q[a],q[b]);}}
   E f=eval(q,0);if(f.s>=e.s){if(f.s>e.s)stale=0;else stale++;g=q;e=f;}else stale++;}
  if(e.s>4){if(!out.insert(g).second)continue;
   // simplify: wall in or clear away what isn't needed
   double keep=e.s;for(int pass=0;pass<2;pass++)for(int a=0;a<w*h;a++)if(g[a]!='#'&&g[a]!='S'&&g[a]!='G'){for(char z:{'#','.'}){if(g[a]==z||(z=='.'&&g[a]=='.'))continue;string q=g;q[a]=z;E f=eval(q,0);if(f.s>4&&f.s>=e.s-1.2){g=q;e=f;break;}}}
   printf("%.1f states %zu",e.s,e.r.states);for(auto&t:e.r.tape)printf(" %s",t.c_str());puts("");for(auto&r:rows(g)){for(char ch:r)printf("%s",(r[0]=='@'?string(1,ch):arrows(ch)).c_str());puts("");}puts("");fflush(stdout);}
 }}
