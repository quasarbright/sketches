// Complete search for rooms with one or two lockers (J), and maybe one ordinary battery (b), for two selves and one portal: every timeline they
// could make, with each battery followed by name, so it can tell which battery each locker was paid back with. A port of
// ../engine.js for walls, floor, belts (> < ^ v), doors, sockets and plates of any color, lockers and batteries that never run out.
//   g++ -O3 -o /tmp/swap tools/swap-search.cpp && /tmp/swap < map.txt          the shortest way to win for each thing carried back
//   /tmp/swap bad < map.txt     only wins where some locker was not paid by the older self with a battery from somewhere else
//   /tmp/swap goo / badgoo      the same, with a used portal you can walk over
//   /tmp/swap fuzz              random games, to compare with the engine
#include <bits/stdc++.h>
using namespace std; typedef unsigned long long u64; typedef signed char i8;
enum{FLOOR,WALL,DOOR,PORTAL,GOAL,SOCK,BELT,PLATE,LOCK};
int w,h,st=-1,prt=-1,bat=-1,kind[256],col[256],num[256],bd[256],NB[256][4];const int opp[]={1,0,3,2};vector<int> sock,plate,lock_;bool goo=0;
struct S{short pos[2];i8 b[2],s[2],dead[2];i8 pw[3];i8 jl[2],jby[2],shut[2],ok[2];bool fl,used,owed;bool open[3];};
inline bool here(const S&a,int k){return !a.s[k]&&!a.dead[k];}
inline int occ(const S&a,int i){for(int k=0;k<2;k++)if(a.pos[k]==i&&here(a,k))return k;return -1;}
void doors(const S&a,bool*o){for(int c=0;c<3;c++){int n=0,g=0,m=0,q=0;for(size_t j=0;j<sock.size();j++)if(col[sock[j]]==c){n++;g+=a.pw[j]>0;}for(int i:plate)if(col[i]==c){m++;q+=occ(a,i)>=0;}o[c]=(n&&n==g)||(m&&m==q);}}
inline bool blocked(const S&a,int i,int who){int k=kind[i];return k==WALL||(k==DOOR&&!a.open[col[i]])||(k==PORTAL&&!goo&&(a.used||who!=0));}
inline void enter(S&a,int k){int p=a.pos[k],q=num[p];
 if(a.fl&&p==bat&&!a.b[k]){a.b[k]=1;a.fl=0;}
 if(kind[p]==LOCK&&!a.shut[q]){if(a.b[k]){if(!a.jl[q]){a.jl[q]=a.b[k];a.jby[q]=k;a.b[k]=0;}}
  else if(a.jl[q]){if(k==0){a.shut[q]=1;a.ok[q]=a.jby[q]==1&&a.jl[q]!=2+q;a.b[k]=2+q;}else a.b[k]=a.jl[q];a.jl[q]=0;}else if(k==0)a.owed=1;}
 if(kind[p]==SOCK){if(!a.pw[q]&&a.b[k]){a.pw[q]=a.b[k];a.b[k]=0;}else if(a.pw[q]&&!a.b[k]){a.b[k]=a.pw[q];a.pw[q]=0;}}
 if(kind[p]==PORTAL&&!a.used&&(goo||k==0)){a.s[k]=1;a.used=1;}else if(kind[p]==GOAL&&!a.s[k])a.s[k]=2;}
void step(S&a,const i8*act){
 int belt[2]={-1,-1};bool wall[2]={0,0};
 {bool al[2]={0,0};int ds[2]={-1,-1};for(int k=0;k<2;k++)if(here(a,k)&&kind[a.pos[k]]==BELT){al[k]=1;ds[k]=NB[a.pos[k]][bd[a.pos[k]]];}
  if(al[0]&&al[1]&&ds[0]==ds[1])al[0]=al[1]=0;
  while(al[0]||al[1]){bool pr=0;for(int k=0;k<2;k++)if(al[k]){int to=ds[k];bool ok=1;belt[k]=bd[a.pos[k]];if(blocked(a,to,k)){ok=0;wall[k]=1;}
    if(ok&&occ(a,to)>=0){if(al[1-k]&&a.pos[1-k]==to)continue;ok=0;}
    if(ok){a.pos[k]=to;enter(a,k);}al[k]=0;pr=1;}if(!pr)break;}}
 bool pd[2]={0,0};for(int k=0;k<2;k++)if(here(a,k)&&act[k]!=4&&!(wall[k]&&belt[k]==opp[act[k]]))pd[k]=1;
 {int cl[4],who[4],n=0;for(int k=0;k<2;k++)if(pd[k]){int to=NB[a.pos[k]][act[k]];cl[n]=to;who[n++]=k;int o=occ(a,to);if(o>=0&&!pd[o]&&NB[to][act[k]]>=0){cl[n]=NB[to][act[k]];who[n++]=k;}}
  bool kl[2]={};for(int i=0;i<n;i++)for(int j=0;j<n;j++)if(who[i]!=who[j]&&cl[i]==cl[j])kl[who[i]]=1;for(int k=0;k<2;k++)if(kl[k])pd[k]=0;}
 auto tr=[&](int k){int to=NB[a.pos[k]][act[k]];if(blocked(a,to,k))return 0;int o=occ(a,to);
  if(o>=0){if(pd[o])return 2;int by=NB[to][act[k]];if(by<0||blocked(a,by,o)||occ(a,by)>=0)return 0;a.pos[o]=by;enter(a,o);}
  a.pos[k]=to;enter(a,k);return 1;};
 while(pd[0]||pd[1]){bool pr=0,was[2]={pd[0],pd[1]};for(int k=0;k<2;k++)if(was[k]&&pd[k]){if(tr(k)==2)continue;pd[k]=0;pr=1;}if(!pr)break;}
}
void turn(S&a,const i8*act){S base=a;step(a,act);bool d[3],op[3];doors(a,d);for(int i=0;i<3;i++)op[i]=d[i]&&!base.open[i];
 while(op[0]||op[1]||op[2]){S b=base;for(int i=0;i<3;i++)b.open[i]|=op[i];step(b,act);bool e[3];doors(b,e);bool ok=1;for(int i=0;i<3;i++)if(op[i]&&!e[i])ok=0;if(ok){a=b;break;}for(int i=0;i<3;i++)op[i]=op[i]&&e[i];}
 doors(a,a.open);for(int k=0;k<2;k++)if(here(a,k)&&kind[a.pos[k]]==DOOR&&!a.open[col[a.pos[k]]])a.dead[k]=1;}
u64 key(const S&a){u64 r=1;auto p=[&](int v,int n){r=r<<n|v;};for(int k=0;k<2;k++){p(a.s[k],2);p(a.s[k]?0:a.pos[k],8);p(a.s[k]?0:a.b[k],2);}for(int j=0;j<3;j++)p(a.pw[j],2);for(int j=0;j<2;j++){p(a.jl[j],2);p(a.jby[j]&&a.jl[j],1);p(a.shut[j],1);p(a.ok[j],1);}p(a.fl,1);p(a.used,1);return r;}
int main(int argc,char**argv){string mode=argc>1?argv[1]:"";bool bad=mode.find("bad")!=string::npos;goo=mode.find("goo")!=string::npos;string l;vector<string>R;while(getline(cin,l)&&l.size())if(l[0]!='@')R.push_back(l);
 h=R.size();w=R[0].size();if(w*h>255){puts("too big");return 1;}for(int i=0;i<w*h;i++){char c=R[i/w][i%w];kind[i]=c=='#'?WALL:c=='G'?GOAL:FLOOR;size_t q;
  if(c=='S')st=i;if(c=='b')bat=i;if(c=='P'){kind[i]=PORTAL;prt=i;}if((q=string("DEF").find(c))!=string::npos){kind[i]=DOOR;col[i]=q;}
  if((q=string("str").find(c))!=string::npos){kind[i]=SOCK;col[i]=q;num[i]=sock.size();sock.push_back(i);}if((q=string("pq").find(c))!=string::npos){kind[i]=PLATE;col[i]=q;plate.push_back(i);}
  if((q=string("^v<>").find(c))!=string::npos){kind[i]=BELT;bd[i]=q;}if(c=='J'){kind[i]=LOCK;num[i]=lock_.size();lock_.push_back(i);}
  int x=i%w,y=i/w;NB[i][0]=y?i-w:-1;NB[i][1]=y<h-1?i+w:-1;NB[i][2]=x?i-1:-1;NB[i][3]=x<w-1?i+1:-1;}
 auto init=[&](int c){S a;memset(&a,0,sizeof a);a.fl=bat>=0;a.pos[0]=st;a.pos[1]=prt;a.b[1]=c;for(int j=lock_.size();j<2;j++)a.ok[j]=1;doors(a,a.open);return a;};
 if(mode=="fuzz"){mt19937 g(7);for(int run=0;run<4000;run++){int c=g()%(2+lock_.size());if(c==1&&bat<0)c=0;S a=init(c);printf("R %d\n",c);i8 A[2]={4,4};for(int t=0;t<70;t++){for(int k=0;k<2;k++)if(g()%3)A[k]=g()%5;turn(a,A);if(a.owed)break;printf("%d%d",A[0],A[1]);for(int k=0;k<2;k++)printf(" %d,%d,%d,%d",a.pos[k],a.b[k],a.s[k],a.dead[k]);for(size_t j=0;j<sock.size();j++)printf(" %d",a.pw[j]);for(size_t j=0;j<lock_.size();j++)printf(" %d,%d",a.jl[j],a.shut[j]);puts("");if(a.dead[0]||a.dead[1]||a.s[1])break;}}return 0;}
 for(int c=0;c<2+(int)lock_.size();c++){if(c==1&&bat<0)continue;vector<S>Q{init(c)};vector<unsigned>par{0};vector<i8>ac{0};unordered_set<u64>seen;seen.reserve(1<<22);seen.insert(key(Q[0]));long fin=-1;
  for(size_t H=0;H<Q.size()&&fin<0;H++){S b0=Q[H];for(int n=0;n<25;n++){i8 A[2]={(i8)(n%5),(i8)(n/5)};if((b0.s[0]&&A[0]!=4)||(b0.s[1]&&A[1]!=4))continue;S b=b0;turn(b,A);
    if(b.owed||b.dead[0]||b.dead[1]||b.s[0]==2||b.s[1]==1||(b.s[0]==1&&!b0.s[0]&&b.b[0]!=c))continue;if(bad&&b.ok[0]&&b.ok[1])continue;
    if(!seen.insert(key(b)).second)continue;Q.push_back(b);par.push_back(H);ac.push_back(n);if(b.s[0]&&b.s[1]){fin=Q.size()-1;break;}}}
  const char*nm[]={"nothing","the battery","the first locker's","the second locker's"};printf("carry %s: ",nm[c]);if(fin<0){printf("none (%zu states)\n",Q.size());continue;}
  string o[2];for(long i=fin;i;i=par[i])for(int k=0;k<2;k++)if(!Q[par[i]].s[k])o[k]+="udlrw"[k?ac[i]/5:ac[i]%5];reverse(o[0].begin(),o[0].end());reverse(o[1].begin(),o[1].end());printf("%zu turns%s (%zu states)\n  %s\n  %s\n",o[1].size(),Q[fin].ok[0]&&Q[fin].ok[1]?", swapped":", NOT swapped",Q.size(),o[0].c_str(),o[1].c_str());}
}
