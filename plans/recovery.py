"""Run python plans/recovery.py for a three-patrol endurance test."""
from combat import fight, rng, stats, N

def recover(hp,limits,remaining,strength,rest):
    if rest:
        return limits.copy(),remaining
    hp=[max(1,v) for v in hp]
    for i in sorted(range(len(hp)),key=lambda j:hp[j]/limits[j]):
        if remaining and hp[i]*2<=limits[i]:
            hp[i]=min(limits[i],hp[i]+strength)
            remaining-=1
    return hp,remaining

def trial(team,strength,camp):
    limits=[stats[k][0] for k in team]
    start=len(team) if strength else 0
    wins=[0]*3
    spent=0
    for i in range(N):
        rng.seed(61000+i)
        hp,left=limits.copy(),start
        for stage in range(3):
            won,_,_,heroes,_=fight(team,'KSAS','base',hp)
            if not won: break
            wins[stage]+=1
            if stage<2:
                hp,left=recover([h.hp for h in heroes],limits,left,strength,
                                camp=='each' or (camp=='before_final' and stage==1))
        spent+=start-left
    assert N>=wins[0]>=wins[1]>=wins[2]
    print(team,strength,camp,*(round(w*100/N,1) for w in wins),round(spent/N,2),sep=',')

if __name__=='__main__':
    assert recover([0,4,7],[7,8,9],1,5,False)==([6,4,7],0)
    assert recover([0,4],[7,8],2,5,True)==([7,8],2)
    assert recover([0],[7],0,0,False)==([1],0)
    print('party,potion_hp,camp,clear_1_pct,clear_2_pct,clear_3_pct,mean_potions_used')
    for party in ('FRPW','FPWB','FWCB'):
        for power,camp in [(0,'none'),(3,'none'),(5,'none'),(7,'none'),(0,'before_final'),(5,'before_final'),(0,'each')]:
            trial(party,power,camp)
