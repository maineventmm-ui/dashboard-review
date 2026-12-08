"""Builds site/review-data.js: the features being reviewed and each layout board's starting groups.
   python tools/build_data.py <path to the platform's app/frontend/src/preview/dash/core.js>
   The feature rows are in tools/rows.py. The starting groups come from the platform's own menus."""
import sys, re, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rows
EV='e80143e6-534f-46a5-a011-01488c837459'; TOUR='5a730d44-2b42-4735-832d-4ce07c324df9'
OPEN={'[event]':EV,'[tour]':TOUR,'[id]':EV,'[handle]':'nova_events'}
SPECIAL={'/checkin/[event]':'/checkin/rod-wave-afterparty','/studio/[id]':'/studio/money-room-live','/promoter/gigs/[event]':'/promoter/gigs/1b2815d5-e966-4a9b-aa12-cce034254569','/dashboard':'/dashboard/promoter','/events/[event]/studio':'/events/founders-live-seminar/studio'}
def dash_of(area,who):
    if area.startswith('Organizer:'): return 'organizer'
    if area.startswith('Venue'): return 'venue'
    if area=='Promoter portal': return 'promoter'
    if area.startswith('Creator studio') and ('Creators' in who or who=='Organizers'): return 'creator'
    if area=='Door and staff': return 'door'
    return None
feats=[]; seen=set()
def add(dash,area,title,page,desc,old=''):
    fid=re.sub(r'[^a-z0-9]+','-',(dash+'-'+page.strip('/').replace('[','').replace(']','')).lower()).strip('-')
    if fid in seen: return
    seen.add(fid)
    op=SPECIAL.get(page)
    if not op:
        op=page
        for k,v in OPEN.items(): op=op.replace(k,v)
    rx='^'+re.sub(r'\\\[[a-z]+\\\]','[^/]+',re.escape(page))+'$'
    if page=='/dashboard': rx='^/dashboard(/promoter)?$'
    feats.append({'id':fid,'dash':dash,'area':re.sub(r'^Organizer: ','',area).capitalize() if area.startswith('Organizer:') else area,'title':title,'page':page,'open':op,'rx':rx,'desc':desc})
for area,f,p,who,old,d in rows.R:
    ds=dash_of(area,who)
    if not ds: continue
    add(ds,area,f,p,d,old)
add('venue','Venue (clubs and lounges)','Venue home','/dashboard/venue','The venue owner\'s home: tonight\'s event, the next 6 weeks, booking requests, settlements to sign, promoters by bar spend and paperwork.')
add('venue','Venue (clubs and lounges)','Club and lounge home','/dashboard/club','The club\'s home: the next night, guest lists, last Saturday\'s numbers, servers, the last four weekends and promoter nights booked.')
add('promoter','Promoter portal','Influencer home','/dashboard/creator','The influencer\'s home: offers, what is due this week, posts that sold, earnings, leaderboard, links and code, and who follows them.')
# home screen sections (cards on each dashboard's home), reviewed and arranged like features
HOME={'organizer':('/dashboard/promoter',['Event switcher strip|The row of upcoming events at the top. Tap one to make it the featured event.','Featured event card|The big card: flyer, tickets sold, gross, selling pace, what is needed per day, and quick buttons (copy link, text buyers, check in, view page, manage).','Ticket tiers|Each ticket type and table with how many sold and the money.','Where buyers came from|Share of buyers from Instagram, promoter links, text blasts and direct.','Recent buyers|Latest orders with buyer, event, what they bought, amount, source and status.','Next payout|What lands next and when, with the math: sales, commissions, refunds, venue splits.','Promoters this week|Top promoters by tickets and what each is owed.','Sales this week|Sales by day against last week.','Run of show|The checklist for the featured event with due dates.','Text blasts|Texts scheduled this week and who they go to.','Your season|Calendar of past, upcoming and draft events.']),
 'venue':('/dashboard/venue',['Tonight\'s event card|The night happening now or next, with its numbers.','Calendar, next 6 weeks|Booked, held and open nights.','Requests|Promoters asking to book a night.','Settlement to sign|End of night settlements waiting on a signature.','Promoters by bar spend|Which promoters bring the crowd that spends.','Paperwork|Insurance, licenses and contracts that are due.']),
 'club':('/dashboard/club',['Next night card|The next night with tickets, tables and guest list count.','Guest lists|Lists for the next night and how full they are.','Last Saturday|Door, bar and table numbers from the last big night.','Servers, last Saturday|Sales and tips by server.','Last four weekends|Trend across the last four weekends.','Promoter nights booked|Which promoter has which upcoming night.']),
 'promoter':('/dashboard/creator',['Offers for you|Gigs organizers are offering, with pay.','Due this week|Posts and stories owed this week.','Posts that sold|Which posts drove ticket sales.','Earnings|What was earned and what is pending.','Leaderboard|Where the influencer ranks on an event.','Your links and code|Tracked link and promo code to share.','Who follows you|Audience by city and age.'])}
homes={}
for ds,(page,items) in HOME.items():
    ids=[]
    for it in items:
        t,d=it.split('|')
        fid='home-'+ds+'-'+re.sub(r'[^a-z0-9]+','-',t.lower()).strip('-')
        feats.append({'id':fid,'dash':ds,'area':'Home screen','title':t,'page':page,'open':page,'rx':None,'desc':d,'section':True})
        ids.append(fid)
    homes[ds]=ids
# starting groups for the layout boards, from the site's own menus
src=open(sys.argv[1]).read()
blk=src[src.index('export const FEATURES = {'):src.index('FEATURES.club = FEATURES.venue')]
bypage={}
for f in feats:
    if not f.get('section'): bypage.setdefault(f['page'],f['id'])
def groups(kind):
    part=re.search(r'\n  '+kind+r': \[(.*?)\n  \],',blk,re.S).group(1)
    out=[]
    for m in re.finditer(r'\["([^"]+)", \[(.*?)\]\]\],?\n',part+'\n'):
        cards=[]
        for to,label in re.findall(r'\["([^"]+)", "([^"]+)"\]',m.group(2)+']'):
            pg=to.replace('/studio/money-room-live','/studio/[id]')
            if pg in bypage: cards.append(bypage[pg])
        out.append({'name':m.group(1),'kind':'section','cards':cards})
    return out
def rest(dash,gs,name='Not in a menu today'):
    used={c for g in gs for c in g['cards']}
    left=[f['id'] for f in feats if f['dash']==dash and not f.get('section') and f['id'] not in used]
    if left: gs.append({'name':name,'kind':'section','cards':left})
    return gs
og=groups('promoter')
# keep only organizer features in the organizer board; creator ones live on the creator board
fd={f['id']:f for f in feats}
for g in og: g['cards']=[c for c in g['cards'] if fd[c]['dash']=='organizer']
og=[g for g in og if g['cards']]
boards=[
 {'id':'organizer-menu','name':'Organizer: tools menu','dash':'organizer','groups':rest('organizer',og)},
 {'id':'organizer-home','name':'Organizer: home screen','dash':'organizer','groups':[{'name':'Top of the page','kind':'section','cards':homes['organizer'][:4]},{'name':'Middle','kind':'section','cards':homes['organizer'][4:8]},{'name':'Bottom','kind':'section','cards':homes['organizer'][8:]}]},
 {'id':'venue-menu','name':'Venue and club: tools menu','dash':'venue','groups':rest('venue',groups('venue'))},
 {'id':'venue-home','name':'Venue: home screen','dash':'venue','groups':[{'name':'Home','kind':'section','cards':homes['venue']}]},
 {'id':'club-home','name':'Club: home screen','dash':'venue','groups':[{'name':'Home','kind':'section','cards':homes['club']}]},
 {'id':'promoter-menu','name':'Promoter and influencer: menu','dash':'promoter','groups':rest('promoter',[g for g in [dict(g,cards=[c for c in g['cards'] if fd[c]['dash']=='promoter']) for g in groups('creator')] if g['cards']])},
 {'id':'promoter-home','name':'Influencer: home screen','dash':'promoter','groups':[{'name':'Home','kind':'section','cards':homes['promoter']}]},
 {'id':'creator-menu','name':'Creator studio: menu','dash':'creator','groups':rest('creator',[],'Creator studio')},
 {'id':'door-menu','name':'Door and staff','dash':'door','groups':rest('door',[],'Door and staff')},
]
# club home sections belong to the venue dashboard list
for f in feats:
    if f['id'].startswith('home-club-'): f['dash']='venue'; f['area']='Club home screen'
    if f['id'].startswith('home-venue-'): f['area']='Venue home screen'
DASH=[{'id':'organizer','name':'Organizer','role':'organizer','home':'/dashboard/promoter'},{'id':'venue','name':'Venue and club','role':'organizer','home':'/dashboard/venue'},{'id':'promoter','name':'Promoter and influencer','role':'promoter','home':'/dashboard/creator'},{'id':'creator','name':'Creator studio','role':'organizer','home':'/creator'},{'id':'door','name':'Door and staff','role':'organizer','home':'/door'}]
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','site','review-data.js'),'w').write('window.__REVIEW_DATA='+json.dumps({'features':feats,'boards':boards,'dash':DASH},ensure_ascii=False).replace('<','\\u003c')+';')
from collections import Counter
print(len(feats),Counter(f['dash'] for f in feats)); print([(b['id'],[(g['name'],len(g['cards'])) for g in b['groups']]) for b in boards][:3])
