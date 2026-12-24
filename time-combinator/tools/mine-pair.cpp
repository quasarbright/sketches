// Looks for small rooms with one portal that need both of you: neither the starting self alone nor the one who comes out of the
// portal alone can win. Random rooms from SEED (rows joined with /), changed a little at a time; more score for pushes, less for waits.
// It can't start from nothing, so give it a hand-made room that works. Found the seed of Overtime; Broom Closet came from plain sampling.
//   g++ -O3 -march=native -std=c++17 -pthread -w -o /tmp/pair tools/mine-pair.cpp
//   SEED="row/row/..." /tmp/pair <width> <height> x <seconds> <random seed> [most states]     (width and height without the outer wall)
#define LIB
#include "play-search.cpp"
#include <random>
mt19937_64 rng;int RR(int n){return rng()%n;}
struct St2{int wait[2]={0,0},push[2]={0,0},mv[2]={0,0},turn=0,shoved=0,flips=0,rev=0,odd=0;};
St2 watch(const Lv&L,const Res&r){St2 q;int N=r.tape.size();Sim s(L,N);for(int k=0;k<N-1;k++)s.own[r.o[k]]=k;W a=s.init(r.o,r.bm);char last[3]={0,0,0};const char*D="UDLRW";
 for(int t=0;t<r.turns;t++){i8 A[3]={4,4,4};for(int k=0;k<N;k++)if(t<(int)r.tape[k].size())A[k]=strchr(D,r.tape[k][t])-D;W b=a;s.turn(a,A,t);if((a.open^b.open)&7)q.flips++;
  for(int k=0;k<N;k++)if(!b.s[k]){if(a.pos[k]==b.pos[k]&&!a.s[k])q.wait[k]++;else if(A[k]<4){int to=L.NB[b.pos[k]][A[k]];if(a.pos[k]!=to)q.shoved++;q.mv[k]++;if(s.crat(b,to)>=0)q.push[k]++;if(last[k]&&last[k]!=r.tape[k][t])q.turn++;{const char*z="UDLR";if(last[k]&&(strchr(z,last[k])-z)==((strchr(z,r.tape[k][t])-z)^1))q.rev++;}last[k]=r.tape[k][t];}else q.shoved++;}}
 {Sim z(L,1);W b=z.init({}, {});int n=0;for(int t=0;t<(int)r.tape[0].size();t++){i8 A[3]={(i8)(strchr(D,r.tape[0][t])-D),4,4};if(A[0]<4&&z.crat(b,L.NB[b.pos[0]][A[0]])>=0){W c=b;z.turn(b,A,t);if(memcmp(c.cr,b.cr,4))n++;}else z.turn(b,A,t);}q.odd=n!=q.push[0];}
 return q;}
int main(int c,char**v){int w=atoi(v[1]),h=atoi(v[2]);string items=v[3];double secs=atof(v[4]);rng.seed(atoi(v[5]));size_t cap=c>6?atof(v[6]):60000;double WP=c>7?atof(v[7]):.7;THREADS=1;
 auto now=[]{return chrono::duration<double>(chrono::steady_clock::now().time_since_epoch()).count();};double t0=now();
 auto rows=[&](const string&g){vector<string>R;R.push_back(string(w+2,'#'));for(int y=0;y<h;y++)R.push_back("#"+g.substr(y*w,w)+"#");R.push_back(string(w+2,'#'));return R;};
 struct E{double s;Res r;St2 q;};
 auto eval=[&](const string&g)->E{Lv L;E e;e.s=-1;if(!parse(rows(g),L))return e;{int p=L.P.empty()?0:L.P[0];if(abs(p%L.w-L.goal%L.w)+abs(p/L.w-L.goal/L.w)<4||abs(L.st%L.w-L.goal%L.w)+abs(L.st/L.w-L.goal/L.w)<2)return e;}Res one=play(L,1,cap,60);if(one.capped)return e;if(one.found){e.s=.02*one.turns;return e;}
  {string z=g;size_t p=z.find('P'),st=z.find('S');if(p==string::npos)return e;z[st]='.';z[p]='S';Lv M;if(!parse(rows(z),M))return e;Res x=play(M,1,cap,60);if(x.capped)return e;if(x.found){e.s=1.2+.03*x.turns;return e;}}
  Res r=play(L,2,cap,48);e.r=r;if(!r.ok)return e;St2 q=e.q=watch(L,r);e.s=3;
  int need=0,all=0;for(size_t a=0;a<g.size();a++)if(strchr("cpDPC",g[a])){string z=g;z[a]='.';Lv M;if(!parse(rows(z),M))continue;Res x=play(M,g[a]=='P'?1:2,cap,60);all++;if(!x.found)need++;else if(x.turns>=r.turns)need++;}
  // a piece is needed if taking it out breaks the level or makes it trivially easier (D,P)
  e.s-=1.0*(all-need);
  e.s+=log2(r.states+1)*.6+min(q.push[0],7)*.5+min(q.push[1],7)*.8+(q.push[0]&&q.push[1]?1.5:0)+min(q.turn,16)*.2-WP*(q.wait[0]+q.wait[1])-3*(q.shoved>0)-.5*q.rev-4*q.odd+min(q.flips,4)*.5+min(q.mv[0]+q.mv[1],40)*.05;return e;};
 set<string>out;while(now()-t0<secs){string g(w*h,'.');int dens=10+RR(35);for(auto&ch:g)if(RR(100)<dens)ch='#';vector<int>p(w*h);iota(p.begin(),p.end(),0);shuffle(p.begin(),p.end(),rng);for(size_t i=0;i<items.size();i++)g[p[i]]=items[i];if(getenv("SEED")){string q;for(char ch:string(getenv("SEED")))if(ch!='/')q+=ch;if((int)q.size()==w*h)g=q;}
  E e=eval(g);if(e.s<0)continue;int stale=0;while(stale<300&&now()-t0<secs){string q=g;int k=1+RR(3);for(int i=0;i<k;i++){int a=RR(w*h),b=RR(w*h);if(RR(3)==0)swap(q[a],q[b]);else if(q[a]=='#')q[a]='.';else if(q[a]=='.')q[a]='#';else{swap(q[a],q[b]);}}
   E f=eval(q);if(f.s>=e.s){if(f.s>e.s+.01)stale=0;else stale++;g=q;e=f;}else stale++;if(e.s<3&&stale>80)break;}
  if(e.s>6){if(!out.insert(g).second)continue;
   for(int pass=0;pass<2;pass++)for(int a=0;a<w*h;a++)if(g[a]=='#'||g[a]=='.'){for(char z:{'.','#'}){if(g[a]==z)continue;string q=g;q[a]=z;E f=eval(q);if(f.s>=e.s-(z=='#'?.3:.1)){g=q;e=f;break;}}}
   printf("%.1f wait %d+%d push %d+%d flips %d states %zu",e.s,e.q.wait[0],e.q.wait[1],e.q.push[0],e.q.push[1],e.q.flips,e.r.states);for(auto&t:e.r.tape)printf(" %s",t.c_str());puts("");for(auto&r:rows(g))puts(r.c_str());puts("");fflush(stdout);}
 }}
