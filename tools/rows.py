# [area, feature, page, who, older look also at, what it does]
R = []
def a(area, rows):
    for r in rows:
        f, p, who, old, d = r
        R.append([area, f, p, who, old, d])

a("Buying (public site)", [
 ("Home page", "/", "Everyone", "", "City picker, tonight's events, featured nights and the way into every event. Frozen during the texting review."),
 ("Browse events", "/events", "Everyone", "", "All events and tours with city, date, type and price filters."),
 ("Event page", "/events/[event]", "Everyone", "", "Flyer, date, venue, lineup, tickets with fees shown in the price, tables and the buy button."),
 ("Checkout", "/events/[event]/checkout", "Buyers", "", "Pick tickets, enter details and pay. Promo codes and add ons apply here."),
 ("Waiting room", "/events/[event]/line", "Buyers", "", "Holds buyers in a fair line during a big on sale and lets them in a few at a time."),
 ("Table picker", "/events/[event]/tables", "Buyers", "", "Floor map of booths and sections to pick and book a table."),
 ("Seat picker", "/events/[event]/seats", "Buyers", "/events/[event]/seats/classic", "Pick reserved seats on an arena or theater map, every price shown with fees in."),
 ("Order confirmed", "/checkout/success", "Buyers", "", "Confirms the order and shows the tickets after payment."),
 ("Gift a ticket", "/gift-ticket/[event]", "Buyers", "", "Buy a ticket for someone else. They get a text with the ticket and a note."),
 ("Receive a ticket", "/t/[code]", "Ticket holders", "", "Where someone lands to claim a ticket that was sent or gifted to them."),
 ("Group pay start", "/group/new", "Buyers", "", "Lock a section now and send each friend a link to pay their own share."),
 ("Group pay pool", "/group/[id]", "Group members", "", "Shows who has paid their share of a section and lets the rest pay."),
 ("Gift page", "/gift/[id]", "Gift receivers", "", "Opens a bottle or drink someone sent you."),
 ("Weekend bundle", "/weekend/[slug]", "Buyers", "", "Several events sold as one weekend in one cart and one checkout."),
 ("Waitlist claim", "/waitlist/claim/[id]", "Waitlisted buyers", "", "Claim a spot that opened up from a sold out waitlist."),
 ("Guest list sign up", "/list/[id]", "Guests", "", "Join an organizer's or promoter's guest list for a night."),
 ("Ask for a spot (approval list)", "/r/[code]", "Guests", "", "Request a spot at a private or approval only event."),
 ("Approval status", "/r/[code]/status", "Guests", "", "Shows whether a request was approved and asks the guest to confirm."),
 ("Tonight (inside the venue)", "/tonight/[event]", "Guests inside", "", "For guests at the event: open sections, drink specials and what is happening tonight."),
 ("Guest tab", "/tab/[id]", "Guests inside", "/tab/[id]/classic", "A guest's running bar tab on their phone, with a code to show any bartender."),
 ("Send a drink", "/send", "Guests inside", "/send/classic", "Send a drink or bottle to someone at another table or at the bar."),
 ("Pay at the door", "/pay/[id]", "Guests", "", "Pay for entry or a tab from a link or code at the door."),
 ("Event embed (on other sites)", "/embed/[event]", "Buyers on outside sites", "/embed/[event]/classic", "Ticket box an organizer puts on their own website so fans buy without leaving."),
 ("Merch order confirmed", "/merch/success", "Buyers", "", "Confirms a tour merch purchase."),
 ("Tour page", "/tours/[tour]", "Everyone", "", "Every date on a tour with a ticket link per city."),
 ("Organizer storefront", "/s/[handle]", "Everyone", "", "An organizer's branded store of events and merch."),
 ("Link in bio page", "/link/[handle]", "Everyone", "/link/[handle]/classic", "An organizer's or promoter's link in bio page with their upcoming events."),
 ("Organizer page", "/m/[handle]", "Everyone", "", "An organizer's public page with all their events."),
 ("Nightlife Pass", "/pass", "Fans", "", "Monthly pass for free entry on set nights at partner clubs in several cities."),
 ("Fan membership join", "/membership/[id]", "Fans", "", "Join an organizer's or creator's paid membership."),
 ("Manage a membership", "/membership/manage/[token]", "Members", "", "Change or cancel a membership from the link in the member's email."),
])

a("Fan account", [
 ("My tickets", "/my-tickets", "Ticket holders", "", "Every ticket and pass the fan owns, with QR codes."),
 ("One ticket", "/tickets/[k]", "Ticket holders", "", "A single ticket with its QR code for the door."),
 ("Me hub", "/me", "Fans", "", "The fan's profile, status, lives and replays in one place."),
 ("My library", "/my-library", "Fans", "", "Lives, replays, notes and answers from every creator the fan follows."),
 ("Welcome", "/welcome", "New fans", "", "First screen after sign up, lands on the fan's tickets."),
 ("Two step login", "/account/security", "All accounts", "", "Turn on a second login step and manage sessions."),
])

a("Sign in and account", [
 ("Log in", "/login", "Everyone", "", "Email and password sign in."),
 ("Create account", "/register", "Everyone", "", "Sign up as a fan, organizer or promoter."),
 ("Forgot password", "/forgot-password", "Everyone", "", "Sends a reset link by email."),
 ("Reset password", "/reset-password", "Everyone", "", "Pick a new password from the email link."),
 ("Verify email", "/verify-email", "New accounts", "", "Confirms the email address from the link sent at sign up."),
 ("Unsubscribe", "/unsubscribe/[token]", "Anyone on a list", "", "One click to stop marketing emails."),
])

a("Help, policy and info", [
 ("Help center", "/help", "Everyone", "", "Searchable help guides for buyers, organizers and venues."),
 ("Help guide", "/help/[slug]", "Everyone", "", "One help article."),
 ("Rate a help guide", "/help/rate", "Everyone", "", "Says whether a guide helped."),
 ("Terms of service", "/terms", "Everyone", "", "Platform terms. Frozen during the texting review."),
 ("Privacy policy", "/privacy", "Everyone", "", "Privacy policy. Frozen during the texting review."),
 ("Data request", "/privacy/request", "Everyone", "", "Ask for a copy of your data or to delete it."),
 ("Data request confirm", "/privacy/confirm/[token]", "Everyone", "", "Confirms a data request from the email link."),
 ("Refund policy", "/refunds", "Everyone", "", "Refund rules for buyers."),
 ("Organizer agreement", "/organizer-agreement", "Organizers", "", "The agreement organizers accept to sell on the platform."),
 ("Accessibility", "/accessibility", "Everyone", "", "Accessibility statement and how to ask for help."),
 ("Status", "/status", "Everyone", "", "Whether the site and payments are up."),
 ("What's new", "/whats-new", "Everyone", "", "Recent changes with buttons that open each one."),
])

a("Sales and sign up pages", [
 ("For organizers", "/for-organizers", "Organizers", "", "Pitch page for event companies and promoters."),
 ("For venues", "/for-venues", "Venues", "", "Pitch page for clubs, lounges and arenas."),
 ("Influencers", "/influencers", "Influencers", "", "Pitch and sign up page for influencers who promote events."),
 ("Creators", "/creators", "Creators", "", "Pitch page for creators who sell lives, classes and memberships."),
 ("Demo", "/demo", "Prospects", "", "Book a demo and see the product."),
 ("Try it", "/try", "Prospects", "", "Passcode demo of the dashboards. Off unless a passcode is given."),
 ("App preview", "/app-preview", "Team", "", "The phone app shown on a computer, two versions to compare."),
])

a("Organizer: home and events", [
 ("Dashboard (Box Office home)", "/dashboard", "Organizers", "/dashboard/[kind]", "Today's sales, the next events, recent buyers, next payout and promoters on one screen."),
 ("All tools", "/organizer/tools", "Organizers", "", "Every organizer feature in one place, grouped."),
 ("Manage events", "/organizer/events", "Organizers", "/organizer/classic/events", "List of every event with sales, status and quick actions."),
 ("One event", "/organizer/events/[event]", "Organizers", "/organizer/classic/events/[event]", "One event's sales, tickets, edits, staff, check in and links."),
 ("Event builder", "/organizer/builder", "Organizers", "/organizer/classic/builder", "Create an event step by step: details, tickets, tables, page look."),
 ("Paste a flyer", "/organizer/flyer", "Organizers", "/organizer/classic/flyer", "Upload a flyer and the event fills itself in from it."),
 ("Event options", "/organizer/event-options", "Organizers", "/organizer/classic/event-options", "Settings per event: age, dress code, refunds, ticket limits and more."),
 ("Event videos", "/organizer/events/[event]/videos", "Organizers", "", "Add promo videos to an event page."),
 ("Tour builder", "/organizer/tours/new", "Organizers", "/organizer/classic/tours/new", "Build a tour with many cities and dates at once."),
 ("One tour", "/organizer/tours/[tour]", "Organizers", "/organizer/classic/tours/[tour]", "Sales and settings across every date of a tour, plus merch."),
 ("Weekends and bundles", "/organizer/weekends", "Organizers", "/organizer/classic/weekends", "Package several events into one weekend sold in one cart."),
 ("Floor plans and seating", "/organizer/maps", "Organizers", "/organizer/classic/maps", "Draw a floor plan with tables, sections and seats to sell."),
 ("Find a venue", "/organizer/venues", "Organizers", "/organizer/classic/venues", "Search venues that fit a night and ask to book."),
 ("Event planner", "/organizer/planner", "Organizers", "", "Plan a night's budget: venue, talent, staff, ticket prices, break even."),
 ("Next 12 weeks", "/organizer/planner/forecast", "Organizers", "", "Forecast of the next 12 weeks of events and money."),
 ("Pricing advisor", "/organizer/pricing", "Organizers", "/organizer/classic/pricing", "Suggests ticket prices and when to raise them from sales pace."),
 ("Morning recap", "/organizer/recap", "Organizers", "/organizer/classic/recap", "Next morning summary of last night: sales, door, bar, promoters."),
 ("Live control room", "/organizer/events/[event]/live", "Organizers", "/organizer/classic/events/[event]/live", "Run the night live: door count, sales, sections and alerts."),
 ("Tonight: open sections", "/organizer/live", "Organizers", "/organizer/classic/live", "Sell sections that are still open tonight to people already inside."),
])

a("Organizer: money", [
 ("Orders", "/organizer/orders", "Organizers", "/organizer/classic/orders", "Every order with buyer, tickets, source, refunds and resend."),
 ("Payouts", "/organizer/payouts", "Organizers", "/organizer/classic/payouts", "Balance, payout schedule, instant payout and statements."),
 ("Chargeback defense", "/organizer/defense", "Organizers", "", "Gathers proof (scans, texts, receipts) to fight a chargeback."),
 ("Verified organizer", "/organizer/verified", "Organizers", "", "Apply for the verified badge and its benefits."),
 ("Refer an organizer", "/organizer/refer", "Organizers", "", "Invite other organizers and track the reward."),
])

a("Organizer: selling more", [
 ("Group pay", "/organizer/group-pay", "Organizers", "/organizer/classic/group-pay", "See and manage sections being split by groups."),
 ("Earn your ticket back", "/organizer/referrals", "Organizers", "/organizer/classic/referrals", "Buyers who bring friends get their ticket money back."),
 ("Smart waitlist", "/organizer/waitlists", "Organizers", "/organizer/classic/waitlists", "Waitlist for sold out tiers that sells released tickets in order."),
 ("Instagram DMs", "/organizer/instagram", "Organizers", "/organizer/classic/instagram", "Answer ticket questions from Instagram DMs and send buy links."),
 ("Presales and auto replies", "/organizer/fan-replies", "Organizers", "/organizer/classic/fan-replies", "Presale codes and automatic replies to fans who text or DM."),
 ("Send a bottle", "/organizer/gifts", "Organizers", "/organizer/classic/gifts", "Settings for guests sending bottles and drinks to other tables."),
 ("Guests and VIPs", "/organizer/guests", "Organizers", "/organizer/classic/guests", "Fan list with spend, visits and VIP tags."),
 ("Table notify and first access", "/organizer/table-access", "Organizers", "/organizer/classic/table-access", "Tells top fans first when tables open."),
 ("Guest lists and payouts", "/organizer/guest-lists", "Organizers", "/organizer/classic/guest-lists", "Promoter guest lists, who showed, and what each promoter is owed."),
 ("Approval guest lists", "/organizer/approval-lists", "Organizers", "", "Guests ask for a spot and the organizer approves or declines."),
 ("Fan memberships", "/organizer/memberships", "Organizers", "/organizer/classic/memberships", "Sell monthly memberships with perks."),
 ("Nightlife Pass partner", "/organizer/pass", "Organizers", "/organizer/classic/pass", "Join the Nightlife Pass and get paid for pass holders who come in."),
 ("Influencer marketplace", "/organizer/marketplace", "Organizers", "/organizer/classic/marketplace", "Find and hire influencers to promote an event."),
])

a("Organizer: marketing", [
 ("Email marketing", "/organizer/marketing/email", "Organizers", "/organizer/classic/marketing/email", "Write and send email blasts to fans, with a preview."),
 ("Text blasts (SMS)", "/organizer/marketing/sms", "Organizers", "/organizer/classic/marketing/sms", "Write and send texts to opted in fans, with a phone preview. Sends once texting is approved."),
 ("Push notifications", "/organizer/marketing/push", "Organizers", "/organizer/classic/marketing/push", "Send app notifications to fans."),
 ("Promo codes", "/organizer/marketing/promo-codes", "Organizers", "/organizer/classic/marketing/promo-codes", "Create discount codes with limits and dates."),
 ("Affiliate links", "/organizer/marketing/affiliate-links", "Organizers", "/organizer/classic/marketing/affiliate-links", "Tracked links for promoters and partners that count their sales."),
 ("Embedded links", "/organizer/tools/embeds", "Organizers", "/organizer/classic/tools/embeds", "Buttons and links to put events on other sites."),
 ("Bio page editor", "/organizer/bio", "Organizers", "/organizer/classic/bio", "Build the link in bio page."),
 ("Storefront editor", "/organizer/storefront", "Organizers", "", "Design the branded store page."),
])

a("Organizer: analytics", [
 ("Advanced analytics", "/organizer/analytics/advanced", "Organizers", "/organizer/classic/analytics/advanced", "Sales over time, by event and by tier."),
 ("Audience insights", "/organizer/analytics/audience", "Organizers", "/organizer/classic/analytics/audience", "Who buys: cities, ages, repeat buyers."),
 ("Conversion funnel", "/organizer/analytics/funnel", "Organizers", "/organizer/classic/analytics/funnel", "From page view to checkout to paid, and where people drop off."),
 ("Traffic sources", "/organizer/analytics/traffic", "Organizers", "/organizer/classic/analytics/traffic", "Where buyers came from: Instagram, promoters, texts, direct."),
 ("Revenue breakdown", "/organizer/analytics/revenue", "Organizers", "/organizer/classic/analytics/revenue", "Money in by tickets, tables, fees, refunds and splits."),
])

a("Organizer: team and extensions", [
 ("My team and promoters", "/organizer/team", "Organizers", "/organizer/classic/team", "Add promoters and staff, set commissions and roles."),
 ("Staff", "/organizer/staff", "Organizers", "", "Door and event staff with their links and PINs."),
 ("Connections", "/organizer/connections", "Organizers", "/organizer/classic/connections", "Connect Instagram, payouts and other accounts."),
 ("Integrations", "/organizer/tools/integrations", "Organizers", "/organizer/classic/tools/integrations", "Hook up outside tools like email lists and analytics."),
 ("Automation rules", "/organizer/tools/automation", "Organizers", "/organizer/classic/tools/automation", "If this happens, do that. For example text buyers when a tier sells out."),
 ("Webhooks and API", "/organizer/tools/webhooks", "Organizers", "/organizer/classic/tools/webhooks", "API keys and webhooks for developers."),
 ("Checkout embed", "/organizer/tools/checkout-embed", "Organizers", "/organizer/classic/tools/checkout-embed", "Code to put the full checkout on the organizer's own site."),
 ("Third party apps", "/organizer/tools/apps", "Organizers", "/organizer/classic/tools/apps", "Apps that work with the platform."),
])

a("Door and staff", [
 ("Door check in (scanner)", "/checkin/[event]", "Door staff", "/checkin/[event]/classic", "Scan tickets at the door, count who is in, look up names."),
 ("Pick a door", "/door", "Door staff", "", "Door staff open their link and PIN to start scanning."),
 ("Staff sign in", "/staff", "Staff", "", "Staff open the link their manager texted to get to their screen."),
 ("Staff gifts", "/staff/gifts", "Bar staff", "/staff/gifts/classic", "Bartenders see and serve drinks and bottles guests sent."),
 ("Host meter", "/host/event/[id]", "Event hosts", "/host/event/[id]/classic", "Host's live view of a night: crowd, sales and goals."),
 ("Host alerts", "/host/alerts", "Event hosts", "/host/alerts/classic", "Alerts during the night: capacity, big orders, problems."),
])

a("Promoter portal", [
 ("Portal home", "/promoter", "Promoters", "", "A promoter's gigs, sales, earnings and links."),
 ("Full dashboard", "/promoter/dashboard", "Promoters", "", "Every promoter metric in one place."),
 ("Gig hub", "/promoter/gigs", "Promoters", "", "Open gigs from organizers to promote, with pay."),
 ("One gig", "/promoter/gigs/[event]", "Promoters", "", "Details, link and payout terms for one gig."),
 ("Saved gigs", "/promoter/saved", "Promoters", "", "Gigs the promoter saved for later."),
 ("Find a home", "/promoter/homes", "Promoters", "", "Find venues looking for a promoter's night."),
 ("My contracts", "/promoter/contracts", "Promoters", "", "Signed deals with organizers and venues."),
 ("Deliverables", "/promoter/deliverables", "Promoters", "", "Posts and stories owed for each gig and proof they went out."),
 ("My guest lists", "/promoter/lists", "Promoters", "", "The promoter's guest lists and who showed."),
 ("Payouts", "/promoter/payouts", "Promoters", "", "What the promoter earned and when it pays out."),
 ("Event planner", "/promoter/planner", "Promoters", "/promoter/planner/classic", "Same planner as organizers, for a promoter's own nights."),
 ("Forecast", "/promoter/planner/forecast", "Promoters", "/promoter/planner/forecast/classic", "Next 12 weeks for a promoter."),
])

a("Creator studio (lives and classes)", [
 ("Creator studio home", "/creator", "Creators", "/creator/classic", "A creator's lives, members, products and money."),
 ("Lives and webinars", "/creator/lives", "Creators", "/creator/classic/lives", "Schedule and sell live streams and webinars."),
 ("Memberships", "/creator/memberships", "Creators", "/creator/classic/memberships", "Set up paid membership tiers."),
 ("Members", "/creator/members", "Creators", "/creator/classic/members", "List of members and what they pay."),
 ("Calls", "/creator/calls", "Creators", "/creator/classic/calls", "Sell one on one or group calls."),
 ("Products and replays", "/creator/library", "Creators", "/creator/classic/library", "Sell replays, courses and downloads."),
 ("Affiliates", "/creator/affiliates", "Creators", "/creator/classic/affiliates", "People who earn for selling the creator's products."),
 ("Inbox", "/creator/inbox", "Creators", "/creator/classic/inbox", "Messages from fans and members."),
 ("Programs", "/creator/programs", "Creators", "/creator/classic/programs", "Multi week programs with lessons."),
 ("Challenges", "/creator/challenges", "Creators", "/creator/classic/challenges", "Timed challenges members join."),
 ("Sponsors", "/creator/sponsors", "Creators", "/creator/classic/sponsors", "Sponsor deals and what is owed."),
 ("Settings", "/creator/settings", "Creators", "/creator/classic/settings", "Creator profile and payout settings."),
 ("Host studio", "/studio/[id]", "Creators, organizers", "/studio/[id]/classic", "The control room for going live."),
 ("Event studio", "/events/[event]/studio", "Organizers", "", "Go live for an online event."),
 ("Watch a live", "/live/[id]", "Fans", "/live/[id]/classic", "Watch a live stream."),
 ("Replay", "/live/[id]/replay", "Fans", "", "Watch a past live."),
 ("Event live room", "/events/[event]/live", "Ticket holders", "", "Room for an online event, opens for ticket holders."),
 ("Watch (online class)", "/events/[event]/watch", "Ticket holders", "/events/[event]/watch/classic", "Lessons and video for an online event."),
 ("Creator page", "/c/[handle]", "Everyone", "/c/[handle]/classic", "A creator's public page."),
 ("Program page", "/p/[id]", "Fans", "", "Public page for a program."),
 ("Challenge page", "/ch/[id]", "Fans", "", "Public page for a challenge."),
])

v = [
 ("Venue tools home", "/venue", "All venue features in one place."),
 ("Tonight (full view)", "/venue/tonight", "The whole night on one screen: door, bar, tables, staff."),
 ("Bar register", "/venue/register", "Point of sale for the bar."),
 ("Tables and bottles", "/venue/tables", "Table bookings, minimums and bottle orders."),
 ("Table view", "/venue/table-view", "Floor map showing which tables are seated, open or due."),
 ("Table notify and first access", "/venue/table-access", "Tells top guests first when tables open."),
 ("Kitchen and hookah", "/venue/kitchen", "Kitchen and hookah tickets from the register."),
 ("Door and capacity", "/venue/door", "Live head count against capacity, in and out."),
 ("Checks and refunds", "/venue/checks", "Open checks, voids and refunds."),
 ("Cash drawers", "/venue/drawers", "Count drawers in and out per shift."),
 ("Guests and loyalty", "/venue/guests", "Guest list with visits, spend and loyalty."),
 ("Staff and commissions", "/venue/staff", "Staff list with sales and commissions."),
 ("Shifts", "/venue/shifts", "Schedule shifts and track hours."),
 ("Roles and PINs", "/venue/roles", "What each role can do, and staff PINs."),
 ("Tip pools", "/venue/tips", "Split tips across staff by rule."),
 ("Staff phone app", "/venue/me", "What a staff member sees on their phone."),
 ("Nights and promoters", "/venue/nights", "Which promoter has which night and the deal."),
 ("Promoter match", "/venue/match", "Find promoters for open nights."),
 ("Guest lists and payouts", "/venue/lists", "Promoter guest lists and what each is owed."),
 ("Promoter drink tickets", "/venue/drink-tickets", "Drink tickets given to promoters and how many were used."),
 ("Sent drinks", "/venue/sends", "Drinks guests sent to each other, to serve and settle."),
 ("Private events", "/venue/private", "Book and run private events."),
 ("Over serving alerts", "/venue/serving", "Flags guests who may be over served."),
 ("Theft flags", "/venue/flags", "Flags patterns like no sale drawer opens, voids and comps."),
 ("Chargebacks", "/venue/disputes", "Disputed card charges and the proof to fight them."),
 ("Night planner", "/venue/planner", "Plan a night's costs and break even."),
 ("12 week forecast", "/venue/forecast", "Forecast of the next 12 weeks."),
 ("Ask your numbers", "/venue/ask", "Ask a question about the venue's numbers in plain words."),
 ("Invoices and reorder", "/venue/invoices", "Supplier invoices and reorders."),
 ("Payroll", "/venue/payroll", "Pay staff from hours and tips."),
 ("Funding", "/venue/funding", "Cash advance offers based on sales."),
 ("Tap to Pay", "/venue/tap", "Take cards on a phone."),
 ("Support", "/venue/support", "Get help from the team."),
 ("Night settlement", "/venue/settlement", "End of night settle up with promoters and staff."),
 ("Reports", "/venue/reports", "Sales, labor and product reports."),
 ("Loss prevention", "/venue/audit", "Audit trail of voids, comps and changes."),
 ("Menu and pricing", "/venue/menu", "Menu items and prices, happy hours."),
 ("Recipes and pour cost", "/venue/recipes", "Drink recipes and cost per pour."),
 ("Inventory", "/venue/inventory", "Stock counts and variance."),
 ("Purchasing", "/venue/purchasing", "Orders to suppliers."),
 ("Hardware", "/venue/hardware", "Card readers, printers and tablets."),
 ("Integrations and API", "/venue/integrations", "Connect outside tools."),
 ("Group rollup", "/venue/group", "Numbers across several venues."),
 ("Morning recap", "/venue/recap", "Next morning summary of last night."),
 ("Pass partner", "/venue/pass", "Take part in the Nightlife Pass."),
 ("Booking calendar", "/venue/arena", "Arena and booked room calendar of holds and confirmed dates."),
 ("Holds, kills and comps", "/venue/arena/holds", "Seats held, killed or comped per event."),
 ("Configurations and caps", "/venue/arena/configs", "Room setups and capacity per setup."),
 ("Ticket scaling", "/venue/arena/scaling", "Set price levels across the seat map."),
 ("Box office and will call", "/venue/arena/box-office", "Sell at the window and hand out will call."),
 ("Concessions", "/venue/arena/concessions", "Food and drink stands at an arena."),
 ("Cashless wristbands", "/venue/arena/bands", "Wristbands loaded with money to pay inside."),
 ("Event settlement", "/venue/arena/settlement", "Settle an arena event with the promoter."),
]
CLASSIC_VENUE = {"/venue/register","/venue/tables","/venue/table-view","/venue/door","/venue/me","/venue/arena","/venue/arena/holds","/venue/planner","/venue/forecast","/venue/arena/configs","/venue/arena/scaling","/venue/reports","/venue/audit","/venue/tonight","/venue/staff","/venue/shifts","/venue/nights","/venue/settlement","/venue/inventory","/venue/hardware","/venue/checks","/venue/drawers","/venue/guests","/venue/menu","/venue/roles","/venue/tips","/venue/kitchen","/venue/arena/box-office","/venue/match","/venue/integrations","/venue/group","/venue/support"}
for f,p,d in v:
    old = p.replace("/venue","/venue/classic",1) if p != "/venue" else ""
    area = "Venue: arenas" if p.startswith("/venue/arena") else "Venue (clubs and lounges)"
    R.append([area, f, p, "Venues", old, d])

a("Admin (Main Event team only)", [
 ("Admin overview", "/admin", "Admin", "/admin/classic", "Platform totals, alerts and what needs a decision."),
 ("Accounts", "/admin/accounts", "Admin", "", "Every account, with search, roles and suspend."),
 ("Applications", "/admin/applications", "Admin", "", "Organizer and venue applications to approve."),
 ("Event review", "/admin/review", "Admin", "", "New events waiting for approval before they go public."),
 ("Verified badges", "/admin/verified", "Admin", "", "Approve or remove verified organizers."),
 ("Money", "/admin/money", "Admin", "", "Payments, payouts, fees and holds across the platform."),
 ("Tax", "/admin/tax", "Admin", "", "Tax settings and tax forms."),
 ("Safety", "/admin/safety", "Admin", "", "Fraud and safety flags."),
 ("Support", "/admin/support", "Admin", "", "Support tickets from buyers and organizers."),
 ("Referrals", "/admin/referrals", "Admin", "", "Organizer referrals and rewards."),
 ("Find anything", "/admin/find", "Admin", "", "Search orders, tickets, people and events."),
 ("Sign ins", "/admin/sign-ins", "Admin", "", "Recent sign ins and unusual ones."),
 ("Invites", "/admin/invites", "Admin", "", "Invite codes for new organizers."),
 ("Sign up funnel", "/admin/signups", "Admin", "", "How many people start and finish signing up."),
 ("Privacy requests", "/admin/privacy", "Admin", "", "Data copy and delete requests to handle."),
 ("Platform settings", "/admin/settings", "Admin", "", "Fees, switches and platform wide settings."),
])
