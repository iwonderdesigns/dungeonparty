"""Level-one benchmark. Run python plans/combat.py > results.csv"""
from itertools import combinations
from random import Random
import sys
N = int(sys.argv[1]) if len(sys.argv)>1 else 3000
rng = Random()
def die(n): return int(rng.random()*n)+1

# HP, AC, Dexterity. K captain, S scout, A archer.
stats = dict(F=(12,16,1),R=(11,14,3),P=(9,14,3),W=(7,12,1),
             C=(10,16,0),B=(9,13,2),K=(18,14,1),S=(7,12,2),A=(6,12,2))
class Unit:
    def __init__(self,k,z,opt):
        self.k,self.z=k,z
        self.max,self.ac,self.dex=stats[k]
        if k=='W' and opt=='nine': self.max=9
        self.hp,self.down,self.mock,self.smoke,self.charges=self.max,False,False,0,2
        self.shield=None
        self.init=die(20)+self.dex,rng.random()
    def hurt(self,x):
        if self.guard:
            x=max(0,x-1)
            self.guard=False
        self.hp=max(0,self.hp-x)
        if not self.hp:self.down=True

def attack(t,bonus,n,count,flat,adv=0):
    r=die(20)
    if adv:r=(max if adv>0 else min)(r,die(20))
    if r==20 or r+bonus>=t.ac+3*(t.shield is not None):
        t.hurt(flat+sum(die(n) for _ in range(count*(1+(r==20)))))

def fight(team,foes,opt,hp=None):
    H=[Unit(k,0,opt) for k in team]
    if hp is not None:
        for hero,value in zip(H,hp,strict=True):
            assert 1<=value<=hero.max
            hero.hp=value
    E=[Unit(k,int(k=='A' and opt!='cluster'),opt) for k in foes]
    order=sorted(H+E,key=lambda x:x.init,reverse=True)
    tried=False
    command=True
    turns=0
    def enemy(a):
        nonlocal turns
        turns+=1
        t=rng.choice([h for h in H if h.hp])
        cap=a.k=='K'
        attack(t,4+cap,8 if cap else 6,1,1+cap,-int(a.mock or a.smoke>=rd))
        a.mock=False
    for rd in range(1,21):
        for h in H:h.guard=h.k=='F'
        for e in E:e.guard=False
        for a in order:
            for h in H:
                if h.shield==a:h.shield=None
            if not a.hp:continue
            live=[e for e in E if e.hp]
            k=a.k
            if a in E:
                enemy(a)
                allies=[e for e in live if e!=a]
                if k=='K' and command and allies and any(h.hp for h in H):
                    command=False
                    enemy(rng.choice(allies))
            else:
                turns+=1
                t=min(live,key=lambda x:x.hp)
                zone=max(([e for e in live if e.z==z] for z in (0,1)),key=len)
                low=min(H,key=lambda h:h.hp/h.max)
                if opt=='truce' and k=='P' and 0<E[0].hp<5 and not tried:
                    tried=True
                    if die(20)+1>=10:return True,rd,turns,H,True
                    continue
                if k in 'CB' and opt!='dry' and a.charges and low.hp<=low.max*.4:
                    a.charges-=1
                    low.hp=min(low.max,low.hp+die(8 if k=='C' else 6)+3+2*(k=='C' and low!=a))
                elif k=='F' and opt=='protect' and rd==1 and any(h.k=='W' and h.hp for h in H):
                    w=next(h for h in H if h.k=='W' and h.hp)
                    a.z=w.z
                    w.shield=a
                elif k=='F': 
                    a.z=t.z
                    power=a.charges>0
                    a.charges-=power
                    attack(t,5,8,1+power,3,power and opt!="plain")
                elif k=='R':
                    if a.charges:
                        a.charges-=1
                        for _ in range(2):
                            if t.hp: attack(t,5,6,1,2)
                    else: attack(t,5,8,1,3)
                elif k=='P':
                    if opt=='smoke' and rd==1 and len(zone)>1:
                        for e in zone:e.smoke=rd
                    else:attack(t,5,6,1+any(h!=a and h.hp and h.z==t.z for h in H),3)
                elif k=='W' and a.charges and opt!='bolt':
                    a.charges-=1
                    dmg=die(6)+die(6)
                    for e in zone:e.hurt(dmg//2 if die(20)+e.dex>=13 else dmg)
                elif k=='W':attack(t,5,10,1,0)
                elif k=='C':
                    if die(20)+t.dex<13:t.hurt(die(8)+2)
                elif k=='B' and die(20)<13:
                    t.hurt(die(6)+2)
                    t.mock=True
            win=not any(e.hp for e in E)
            if win or not any(h.hp for h in H):
                return win,rd,turns,H,False
    raise RuntimeError('round limit')

def batch(label,teams,foes,opt='base'):
    rng.seed(521)
    truces=wins=rounds=turns=downs=skips=0
    rates={k:[] for k in 'FRPWCB'}
    for i in range(N):
        win,r,t,H,deal=fight(teams[i%len(teams)],foes,opt)
        truces+=deal
        wins+=win
        rounds+=r
        turns+=t
        downs+=any(h.down for h in H)
        skips+=r==1
        for h in H:rates[h.k].append(h.down)
    def pct(n):return round(100*n/N,1)
    print(label,foes,opt,pct(wins),round(rounds/N,2),round(turns/N,2),pct(downs),pct(skips),
          *(round(100*sum(v)/len(v),1) if v else '-' for v in rates.values()),pct(truces),sep=',')
if __name__ == '__main__':
    print('heroes,foes,policy,win_pct,rounds,actions,any_down_pct,one_round_pct,F,R,P,W,C,B,truce_pct')
    for n in range(3,7):
        for m in sorted({3,n,n+1}):
            batch(n,list(combinations('FRPWCB',n)), 'K'+'SA'*((m-1)//2)+'S'*((m-1)%2))
    for team,foes in [('FPWB','KSA'),('FPWB','KSAS'),('FWCB','KSAS')]:
        for opt in ('base','nine','dry','smoke','cluster','bolt'):
            if opt!='smoke' or 'P' in team:batch(team,[team],foes,opt)
    for k in 'FRPWCB':
        batch(k*4,[k*4],'KSAS')

    for opt in ("truce","protect","plain"):
        for foes in ("KSA","KSAS"):
            batch("FPWB",["FPWB"],foes,opt)
    batch("FFFF",["FFFF"],"KSAS","plain")
