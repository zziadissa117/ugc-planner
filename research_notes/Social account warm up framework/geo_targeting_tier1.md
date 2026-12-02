# Steering a new Instagram / TikTok / Facebook account toward tier-1 countries (state of play, 1 Dec 2026)

Reading notes for the report writer:
- Claim labels used throughout: **[A]** = officially documented by the platform, **[B]** = third-party data or experiment (methodology noted), **[C]** = practitioner folklore (forum posts, vendor blogs, single-creator anecdotes).
- Official help pages for Instagram, Facebook and TikTok were read live on 1 Dec 2026 (they carry no publish date; treat the menu paths as "as of 1 Dec 2026").
- BlackHatWorld (BHW) threads sit behind a bot check that was not bypassed; everything attributed to BHW comes from search-engine snippets of those threads, so wording is partial and post dates are mostly unknown. Reddit could not be searched at all (blocked to the crawler). Treat forum evidence as thin.
- Several "how to reach a US audience" pages are written by companies selling VPNs, proxies, tracking tools or clipping networks. They are flagged as vendor marketing where used.
- Pages read in full: all Instagram/Facebook/TikTok help articles cited, the TikTok joint-venture announcement, the Graph API reference, DataReportal (three pages), Lebesgue, AdAmigo, AIR Media-Tech, viral.app, VPN To US (Instagram page), Ayrshare, Jon Loomer, FindClout (tier-1 post), Content Rewards (brief template). Every other third-party citation (and anything marked "snippet") is known only from a search-result summary and should be quoted cautiously.

## 1. Instagram: which country-restriction controls exist in 2025-2026, where they are, what they do

### Takeaway
Instagram has no documented "block these countries" switch for an ordinary account. What exists officially is (1) an account-level **Minimum age** setting for professional accounts that takes a default age plus per-country ages, which practitioners repurpose as a partial country filter (it only removes viewers under the chosen age, up to 25, in that country), and (2) a true per-post **Location restrictions** control that hides a post, story or reel from whole countries - but only inside the paid-partnership (branded content) flow.

### Cited Findings
- **[A]** Account-level minimum age, current path (read 1 Dec 2026): profile > Menu (top right) > **Account type and tools** > under **Your professional tools** tap **Other** > **Minimum age**. "You can add a default age that will be applied everywhere. You can also add ages by country. Country-specific ages will only replace the default age for that country." Then tap Done. — [Instagram Help: Set up a minimum age for your Instagram account](https://help.instagram.com/853772598370828)
- **[A]** Requirement: "You must have an Instagram professional account to control your viewers' age." The article does not mention needing a linked Facebook Page. — [Instagram Help](https://help.instagram.com/853772598370828)
- **[A]** Stated purpose and scope: "control the age of your Instagram content's viewers by setting up a minimum age for your account ... a default minimum age that will be applied everywhere, or ... country-specific minimum ages to follow local policies." Side effect: users under the age "may not be able to see your profile's comments", including comments the account leaves on other people's content. — [Instagram Help](https://help.instagram.com/853772598370828)
- **[A]** No statement in that article about any effect on recommendations, reach, or Reels distribution; it describes visibility by age only. — [Instagram Help](https://help.instagram.com/853772598370828)
- **[A]** Per-post location block exists only for branded content. Path when publishing: **Partnership label & ads** > **Add paid partnership label** > select brand partner (up to 2) > **Add audience restrictions**, which offers "Minimum age ... Default Minimum Age for people everywhere and ... Minimum Age by Country" and "**Location restrictions: Prevent people in specific countries or regions from seeing this content.**" Applies to branded-content posts, stories and reels. The same article notes "You can also set a minimum age for all your posts in your creator or business settings." — [Instagram Help: Set audience restrictions for branded content on Instagram](https://help.instagram.com/521368460486230)
- **[A]** Using that flow puts a visible "Paid partnership with" label on the post and Meta's policy requires tagging the business partner whenever branded content is posted. — [Instagram Help: About branded content on Instagram](https://help.instagram.com/316932422966736)
- **[A]** Instagram's creator blog (2022, per search summary) said age and location gating was available on all eligible branded-content and affiliate formats except Live. Older than 2024 - possibly outdated. — [Instagram Creators blog](https://creators.instagram.com/blog/instagram-creators-branded-content-share-right-audience-restrictions)
- **[A]** The minimum-age setting dates from 2020 (business and creator accounts). Older than 2024. — [Digital Information World, Oct 2020](https://www.digitalinformationworld.com/2020/10/you-can-now-set-up-age-limit-on-your.html)
- **[C]** Age ceiling: forum and blog sources say the selectable minimum age runs 13-25, with 25 "the maximum allowed". Not stated in the official article. — [BHW thread "This is how you limit your videos from going viral in India, Mexico, Turkey, etc." (search snippet)](https://www.blackhatworld.com/seo/this-is-how-you-limit-your-videos-from-going-viral-in-india-mexico-turkey-etc.1803019/); [SocialTipsPro](https://socialtipspro.com/instagram-age-restricted-profile/)
- **[C]** Older menu labels used in forum walkthroughs: "creator tools and controls" (or "business tools and controls") > "minimum age" > "By country". These differ from the path in the live help article and should be treated as superseded. — [BHW thread "Unique Trick to Restrict Chosen Countries from viewing posts/profile on Instagram" (search snippet)](https://www.blackhatworld.com/seo/unique-trick-to-restrict-chosen-countries-from-viewing-posts-profile-on-instagram.1738923/)
- **[C]** The same forum posters state the limit plainly: you "can not do it for the entire country"; the age gate "will eliminate a large percentage of views from that country, since users aged 13 to 25 make up a lot of views in most niches." — [BHW 1738923 (snippet)](https://www.blackhatworld.com/seo/unique-trick-to-restrict-chosen-countries-from-viewing-posts-profile-on-instagram.1738923/); [BHW 1803019 (snippet)](https://www.blackhatworld.com/seo/this-is-how-you-limit-your-videos-from-going-viral-in-india-mexico-turkey-etc.1803019/)
- **[C]** One BHW commenter claims a per-Reel "Audience controls" option under the three-dot menu of a published Reel that restricts recommendation in specific countries, "not available on all accounts but on Creator/Business accounts in good standing it usually appears". No official page or second source confirms this; a targeted search for a 2026 Instagram country-targeting feature found none. — [BHW 1803019 (snippet)](https://www.blackhatworld.com/seo/this-is-how-you-limit-your-videos-from-going-viral-in-india-mexico-turkey-etc.1803019/)
- **[C]** Vendor guide (a VPN seller, "Updated September 2026") states "there is no setting that tells Instagram which country to distribute your Reels in" and does not mention the minimum-age setting at all. — [VPN To US (vendor)](https://vpntous.com/creators/instagram)
- **[A]** Creator located abroad: Instagram "will show country-level location information on posts for certain accounts that are based outside the location where the majority of their audience is from. Your primary country or region is determined based on your information and activity on Instagram and Threads, including the stated location on your accounts, devices and connection information." — [Instagram Help: About country location displayed on some Instagram and Threads accounts](https://help.instagram.com/998434327197383)
- **[C]** Vendor claim: Instagram monetization eligibility follows where the creator lives, not where the audience is. — [USposted (vendor)](https://usposted.com/blog/instagram-monetization-countries/)

### Inferences
- "Block all tier 3 countries" on Instagram, done through Minimum age, is really "hide the account from under-25s in those countries". Viewers aged 25+ there still see everything. It is a share-reducer, not a block.
- The official logic (country-specific ages only replace the default) allows two configurations: a blacklist (no default; age 25 for each unwanted country) or a whitelist-style setup (default 25 everywhere; a low age such as 18 for each wanted country). Both follow from the help text; neither is described there as an audience-steering tool.
- The only true country block Instagram documents (Location restrictions) requires the paid-partnership label and a tagged brand partner. A creator whose campaign briefs forbid labelling the post as a partnership cannot use it.
- Because Instagram derives a "primary country" from device and connection information and may display it on posts of accounts whose audience is mostly elsewhere, a creator based in Europe/MENA who succeeds in building a mostly-US audience should expect that Instagram knows, and may show, where the account is run from.

### Gaps
- No official statement on how Minimum age affects recommendations or the initial test audience.
- Maximum number of countries that can be added under Minimum age: not documented anywhere found.
- Whether a linked Facebook Page's country restriction propagates to the Instagram account: no source confirms it; searches returned only unrelated Shopify-commerce region errors. Treat as unverified.
- Whether an age-restricted account is hidden from logged-out viewers on Instagram (as is documented for Facebook Pages): not found.
- Rollout date and coverage of the "country location displayed" label: the help article gives neither.

## 2. Evidence: does blocking countries on Instagram raise tier-1 share and/or views?

### Takeaway
There is no platform statement and no controlled test. The evidence is a handful of anecdotes saying the age-by-country gate cuts the unwanted country's share substantially but not completely, and several forum threads where the dominant explanation for India-heavy views is engagement history and account signals rather than a missing setting.

### Cited Findings
- **[C]** Threads, reply to a creator whose Trial Reel got "over a million views and 155K likes in 3 days, but 35% India and only 11% U.S." despite 80%+ US followers: a replier says setting minimum age to 25 cut India's share on trial reels "by 50-60%", adding "can't restrict them entirely but it helps". Read from a search snippet (the post itself required login); date not captured. — [Threads @travel.keeper post](https://www.threads.com/@travel.keeper/post/DWWJl2Ajvhp/so-is-there-a-trick-to-getting-your-trial-reels-shown-to-people-in-your-country)
- **[C]** BHW thread on limiting views from India, Mexico, Turkey: the method works "but it is a blunt tool"; it helps "mainly by cutting out a massive chunk of the global audience that skews young". A commenter reports that switching to text-heavy English content shifted one account's audience toward the US. — [BHW 1803019 (snippet)](https://www.blackhatworld.com/seo/this-is-how-you-limit-your-videos-from-going-viral-in-india-mexico-turkey-etc.1803019/)
- **[C]** YouTube walkthrough by CreatJustas ("How to Reach a US Audience on Instagram (From Anywhere)"): recommends the minimum-age setting "to block countries with lower spending power", and warns to "be cautious when blocking countries where you already have a large following". Known only from a search snippet of a transcript digest; the digest site closed on 1 Dec 2026. — [Recapio digest (now closed)](https://recapio.com/digest/how-to-reach-a-us-audience-on-instagram-from-anywhere-by-creatjustas)
- **[C]** BHW "Why Are My Reels Getting Mostly Indian Traffic Instead of US Traffic?": a US-targeting creator reports "almost every time I post a Reel, the majority of views come from India" with videos capping "around 300-500 views". Replies blame engagement history ("if most of your reels engage with tier 3 accounts e.g India, it locks in that audience"), population ("Big population=Cheap traffic") and, speculatively, purchased/panel followers from India and Southeast Asia. Fixes offered are content and setup changes, not a settings block. One commenter notes that US-based accounts also get some viewers from India or Mexico and that this is normal. — [BHW 1823801 (snippets)](https://www.blackhatworld.com/seo/why-are-my-reels-getting-mostly-indian-traffic-instead-of-us-traffic.1823801/)
- **[C]** A posting pause of 5-7 days plus deleting underperforming Reels is offered as the fix for a "wrong geo loop". No data. — [BHW 1803019 (snippet)](https://www.blackhatworld.com/seo/this-is-how-you-limit-your-videos-from-going-viral-in-india-mexico-turkey-etc.1803019/)
- **[C]** Recurring thread titles show the complaint is long-standing and India-centred: "My reels getting views from India", "Only Egyptian, Indian, etc. Viewers on Instagram Reels, Fix?", "What is going on!!!! Using US Sim card but audience is from India?" (thread dates unknown; the lower-numbered ones are probably pre-2024). — [BHW 1710024](https://www.blackhatworld.com/seo/my-reels-getting-views-from-india.1710024/); [BHW 1554789](https://www.blackhatworld.com/seo/only-egyptian-indian-etc-viewers-on-instagram-reels-fix.1554789/); [BHW 1447617](https://www.blackhatworld.com/seo/what-is-going-on-using-us-sim-card-but-audience-is-from-india.1447617/)
- **[A]** The mechanism the anecdotes sit on: when a reel is posted, among non-followers it "is initially recommended and shown to a small audience of people we think will enjoy it". No geography is mentioned. — [Instagram Creators blog: Helping creators of all sizes break through](https://creators.instagram.com/blog/helping-creators-of-all-sizes-break-through)
- **[A]** Documented downsides on the Facebook side (see section 7): restricting a Page deletes existing followers who do not fit, hides the Page from logged-out viewers and may block sharing posts to external sites. — [Facebook Help](https://www.facebook.com/help/778445532225441)
- **[A]** Documented downside on Instagram: under-age users may lose sight of the profile's comments, including on other accounts' posts. — [Instagram Help](https://help.instagram.com/853772598370828)

### Inferences
- The setting can lower the unwanted share (anecdotally by roughly half for India on one account) but nobody reports it raising absolute tier-1 views. Removing part of the potential audience cannot add viewers by itself; any tier-1 gain would have to come from Instagram re-testing the reel on other audiences, which no source demonstrates.
- For a creator paid at 1,000 views, the gate is a trade: fewer total views per reel in exchange for a cleaner country split. Whether that trade pays depends on whether the brand checks geography (section 4 shows many do).
- The US-SIM-but-Indian-audience thread title and the Trial Reel anecdote (80%+ US followers, 35% India views) both indicate that account-side signals alone do not determine who a reel is tested on.

### Gaps
- No experiment with a control account. No numbers on total-view change after applying the gate.
- No reports found of the setting being buggy, reverting, or accounts being flagged for using it. Absence of reports is weak evidence given Reddit was unreachable.
- No evidence at all on whether the gate works differently on a brand-new account versus an established one.

## 3. Timing: before the first post, after a few posts, or only when analytics look bad?

### Takeaway
No source tests timing. The reasons practitioners give point toward applying restrictions early (before an audience forms), and Facebook's documentation gives a concrete reason for doing so on Pages; the specific "first two days, before posting" routine is not attested anywhere found.

### Cited Findings
- **[A]** Facebook: "Anyone who likes your Page but doesn't fit the requirements will be deleted ... people who were removed won't be added back unless they like your Page again." — [Facebook Help](https://www.facebook.com/help/778445532225441)
- **[C]** CreatJustas warns about blocking countries "where you already have a large following". — [Recapio digest (snippet; site now closed)](https://recapio.com/digest/how-to-reach-a-us-audience-on-instagram-from-anywhere-by-creatjustas)
- **[C]** Lock-in belief: early engagement from tier-3 accounts "locks in that audience and show yours next posts to that audience". — [BHW 1823801 (snippet)](https://www.blackhatworld.com/seo/why-are-my-reels-getting-mostly-indian-traffic-instead-of-us-traffic.1823801/)
- **[C]** Vendor advice is to have the US-looking setup in place before the app is opened and optionally to create the account while on a US IP "so it starts with a US identity"; it says visible change takes "1-2 weeks". — [VPN To US (vendor)](https://vpntous.com/creators/instagram)
- **[C]** Reactive use also exists: the Threads replier applied the age gate after seeing India dominate trial reels. — [Threads post (snippet)](https://www.threads.com/@travel.keeper/post/DWWJl2Ajvhp/so-is-there-a-trick-to-getting-your-trial-reels-shown-to-people-in-your-country)
- **[A]** Audience demographics only appear once content has reached over 100 accounts, so a brand-new account cannot see its country mix before it posts. — [Instagram Help: About Instagram insights](https://help.instagram.com/788388387972460)

### Inferences
- Setting the gate before the first post is consistent with every reason given (no followers to lose, no "wrong" early engagement to lock in) and has no documented cost on a new account. It is a reasonable default, not a proven one.
- A wait-and-see approach is impossible to run on day one because the country split is not visible until 100+ accounts are reached.

### Gaps
- No source describes or evaluates a "block during the first two days, before posting" routine.
- No source says whether Instagram treats a restriction set on day one differently from one set later.

## 4. The block list: which countries, ranked, and why

### Takeaway
Practitioner sources name very few countries explicitly - India in nearly every one, then Mexico, Turkey and Egypt - so a frequency count is not meaningful. A defensible ranking has to come from data: the countries with the largest user bases on each platform combined with the lowest ad prices. On that basis India is far ahead of everything else on Instagram, followed by Indonesia, Brazil, Turkey, Mexico and the Philippines, then Pakistan, Bangladesh, Egypt, Nigeria and Vietnam.

### Cited Findings
Practitioner mentions (all [C]):
- India, Mexico, Turkey - named in a thread title. — [BHW 1803019](https://www.blackhatworld.com/seo/this-is-how-you-limit-your-videos-from-going-viral-in-india-mexico-turkey-etc.1803019/)
- Egypt, India - named in a thread title. — [BHW 1554789](https://www.blackhatworld.com/seo/only-egyptian-indian-etc-viewers-on-instagram-reels-fix.1554789/)
- India - thread titles and posts. — [BHW 1823801](https://www.blackhatworld.com/seo/why-are-my-reels-getting-mostly-indian-traffic-instead-of-us-traffic.1823801/); [BHW 1710024](https://www.blackhatworld.com/seo/my-reels-getting-views-from-india.1710024/); [BHW 1447617](https://www.blackhatworld.com/seo/what-is-going-on-using-us-sim-card-but-audience-is-from-india.1447617/)
- India, plus "Southeast Asia" generically. — [BHW 1823801 (snippet)](https://www.blackhatworld.com/seo/why-are-my-reels-getting-mostly-indian-traffic-instead-of-us-traffic.1823801/)
- India (35% of a 1M-view Trial Reel). — [Threads post (snippet)](https://www.threads.com/@travel.keeper/post/DWWJl2Ajvhp/so-is-there-a-trick-to-getting-your-trial-reels-shown-to-people-in-your-country)
- Tally across the sources found: India 6, Egypt 1, Mexico 1, Turkey 1. No source found publishes a full list (for example India/Pakistan/Bangladesh/Indonesia/Philippines/Nigeria/...).

User-base size (all [B]; DataReportal ad-audience figures for October 2026, pages updated 5 Nov 2026; ad reach is not monthly actives and can include duplicate and inauthentic accounts; only top-10 lists are published):
- Instagram (1.96bn total): India 515M, USA 180M, Brazil 144M, Indonesia 116M, Japan 63.5M, Turkey 60.2M, Mexico 57.4M, UK 33.7M, Argentina 31.2M, Philippines 29.8M. — [DataReportal: Instagram](https://datareportal.com/essential-instagram-stats)
- TikTok (2.33bn total): Indonesia 240M, Brazil 152M, USA 150M, Mexico 112M, Vietnam 99.7M, Pakistan 94.1M, Philippines 86.4M, Thailand 70.3M, Bangladesh 68.3M, Nigeria 61.4M. — [DataReportal: TikTok](https://datareportal.com/essential-tiktok-stats)
- Facebook (2.32bn total): India 400M, USA 198M, Indonesia 126M, Brazil 106M, Philippines 94.7M, Mexico 92.4M, Vietnam 77.6M, Bangladesh 64.1M, Egypt 51.0M, Thailand 50.7M. — [DataReportal: Facebook](https://datareportal.com/essential-facebook-stats)
- Cross-check, October 2025: India 480.55M Instagram users, USA 181.75M, Brazil 147M. — [Statista (citing DataReportal)](https://www.statista.com/statistics/578364/countries-with-most-instagram-users/)

Ad prices (all [B]; neither source documents its sample or period, and the two disagree by up to about 2x on some countries):
- Lebesgue, "2026 ecommerce benchmark", posted 27 Jul 2026, Facebook Ads CPM: USA $16.08, Qatar $12.67, Saudi Arabia $12.01, UK $11.81, Australia $11.63, Canada $11.47, UAE $10.00, Germany $9.05, New Zealand $9.01, Netherlands $8.58, Ireland $8.26, Kuwait $8.07, France $6.95, Japan $6.73, Spain $6.65, Italy $6.06, Malaysia $5.39, Mexico $3.92, Philippines $3.40, South Africa $2.99, Serbia $2.77, Brazil $2.63, Chile $2.44, Colombia $2.00, Egypt $1.81, India $1.36. — [Lebesgue](https://lebesgue.io/facebook-ads/facebook-cpm-by-country)
- AdAmigo, "projections for 2026" from "industry benchmarks" and "late 2025 data" (published 29 Jan 2026, updated 31 Oct 2026), Meta CPM: USA $23.00, Australia $18.50, Canada $13.40, UK $10.31, Germany $10.05, France $8.05, UAE $6.50, Malaysia $4.80, Mexico $4.50, Brazil $4.20, South Africa $4.20, Colombia $4.00, Thailand $3.90, Argentina $3.80, Peru $3.70, Philippines $3.50, Egypt $2.90, Indonesia $2.80, India $2.60, Kenya $2.40, Pakistan $2.20, Vietnam $2.10, Bangladesh $2.00, Nigeria $1.50. No figures for Turkey, Morocco, Algeria, Iraq or Nepal. — [AdAmigo](https://www.adamigo.ai/blog/meta-ads-cpm-cpc-benchmarks-by-country-2026)
- Short-form creator payout as a second proxy - YouTube Shorts RPM per 1,000 engaged views, AIR Media-Tech ("thousands of channels", period not stated, updated 11 Nov 2026): USA $0.328, Switzerland $0.205, Australia $0.193, UK $0.166, Canada $0.165, Germany $0.163, France $0.102, Brazil $0.045, Mexico $0.040, Turkey $0.024, Philippines $0.023, Indonesia $0.012, India $0.008 (about 40x below the US). — [AIR Media-Tech](https://air.io/en/monetization/what-rpm-can-you-expect-from-shorts-in-2026)
- Another table puts India, Pakistan and Bangladesh at $0.02-0.05 Shorts RPM versus $0.08-0.15 for US/DE - different scale, same ordering. — [Fluxnote](https://fluxnote.io/guides/youtube-shorts-rpm-by-country)

What campaign platforms count as tier 1 (mixed [A-for-that-platform]/[C]):
- Whop: geography is per campaign - "some campaigns have geographic restrictions, and others don't"; no platform-wide tier-1 rule or multiplier found. — [Whop docs: Content Rewards](https://docs.whop.com/manage-your-business/growth-marketing/content-rewards)
- Content Rewards' own brief template (published 10 Nov 2026) uses, as a fill-in placeholder, "at least 40% of views from the US, UK, Canada or Australia, shown in the analytics you attach" and "send an analytics screen recording [48 hours] after posting". — [Content Rewards](https://contentrewards.com/articles/clipping-campaign-brief-template)
- One live campaign page: "Tier 1 only", defined as English-speaking viewers in the US, UK, Canada and Australia; $1.50 CPM, $2,000 budget, $5 minimum payout. — [Campaign page (Notion)](https://app.notion.com/p/WayinVideo-X-Caleb-Hammer_Clipping-Campaign-36b3f2ea3aed80928881e4ac26c092d5)
- Vendor definition: tier 1 "typically means the US, Canada, and the UK", sometimes extended to Australia and Western Europe; tier 2 and 3 are described but no countries are listed (26 Aug 2026). — [FindClout (vendor)](https://findclout.com/blog/tier-1-audience-clipping)
- Vendor claim that most campaigns require 30% or more tier-1 views. — [FindClout pricing post (vendor, via search snippet)](https://findclout.com/blog/clipping-campaign-pricing)
- A YouTuber's account of a Whop campaign requiring over 50% of the audience from tier-1 countries such as the US and Canada. — [Recapio digest (snippet; site now closed)](https://recapio.com/digest/clipping-content-is-a-scam-my-whop-experience-by-shlok-khurana)
- An unattributed campaign document asks for video-specific (not account) analytics showing watch time, view graphs and locations. — [Campaign doc (Google Docs export)](https://docs.google.com/document/d/16vMADS6pL2pyb5MHYaOV6b68DvtG8qL13P2HP9ANK3o/export?format=pdf)
- TikTok Creator Rewards (third-party lists, not TikTok's own page): eight program countries - US, UK, Germany, France, Japan, South Korea, Brazil, Mexico - and only views from program countries count as qualified. Other lists conflict (some substitute Canada/Italy/Spain/Australia). — [Quasa, Jul 2026](https://quasa.io/media/tiktok-creator-rewards-program-eligible-countries-in-2026); conflicting list at [Toptal](https://www.toptal.com/creator/post/how-to-join-the-tiktok-creator-rewards-program)

### Inferences
Ranked restriction list for Instagram (my synthesis from the cited figures: size of the low-priced audience first, price second; "IG/FB/TT" = DataReportal ad audiences in millions, Oct 2026; CPM = Lebesgue / AdAmigo where available; RPM = AIR Shorts):
1. **India** - IG 515 (2.9x the US, by far the largest pool a new reel can be tested on), FB 400; CPM $1.36 / $2.60; RPM $0.008 (lowest listed). Also the only country named in almost every practitioner complaint.
2. **Indonesia** - IG 116, FB 126, TT 240 (largest TikTok audience in the world); CPM - / $2.80; RPM $0.012.
3. **Brazil** - IG 144, FB 106, TT 152; CPM $2.63 / $4.20; RPM $0.045. Third-largest Instagram audience.
4. **Turkey** - IG 60.2; RPM $0.024; named by practitioners. No Meta CPM figure found.
5. **Mexico** - IG 57.4, FB 92.4, TT 112; CPM $3.92 / $4.50; RPM $0.040; named by practitioners.
6. **Philippines** - IG 29.8, FB 94.7, TT 86.4; CPM $3.40 / $3.50; RPM $0.023. English-speaking, so English-language reels travel there easily.
7. **Pakistan** - TT 94.1; CPM - / $2.20; grouped with India at the bottom of Shorts RPM tables.
8. **Bangladesh** - FB 64.1, TT 68.3; CPM - / $2.00.
9. **Egypt** - FB 51.0; CPM $1.81 / $2.90; named by practitioners. Especially relevant if the creator is in North Africa/MENA, since nearby and same-language audiences are the likeliest unintended viewers.
10. **Nigeria** - TT 61.4; CPM - / $1.50 (lowest in the AdAmigo table). English-speaking.
11. **Vietnam** - FB 77.6, TT 99.7; CPM - / $2.10.
12. **Argentina** - IG 31.2; CPM - / $3.80.
13. **Thailand** - FB 50.7, TT 70.3; CPM - / $3.90.
14. **Colombia** - CPM $2.00 / $4.00 (no top-10 audience figure).
Further notes on the list:
- The first six cover every low-priced country in Instagram's own top ten; the Instagram-specific case for positions 7-14 rests on Facebook/TikTok audience size and price, not on Instagram audience data.
- Japan (IG 63.5M) and the Gulf states (Qatar, Saudi Arabia, UAE, Kuwait at $8-13 CPM) are expensive ad markets and are not "tier 3" in ad-value terms, but they also do not count toward a brand's "US/UK/CA/AU" requirement. Whether to restrict them depends on whether the brief counts only those four countries.
- If the creator is physically in a MENA or non-English European country, his own country and its language neighbours are candidates for the list for the same reason Egypt is, regardless of their ad price.
- Countries often seen on informal "tier 3" lists - Nepal, Sri Lanka, Iraq, Algeria, Morocco, Kenya - could not be ranked: only Kenya has a price figure ($2.40) and none appears in a top-10 audience table.

### Gaps
- No published practitioner block list with more than three countries was found; the frequency count asked for could not be produced beyond the tally above.
- No Meta CPM for Turkey, Indonesia (Lebesgue), Pakistan, Bangladesh, Nigeria, Vietnam (Lebesgue), Morocco, Algeria, Iraq, Nepal.
- No Instagram audience figures beyond the top ten (Pakistan, Bangladesh, Egypt, Nigeria, Vietnam on Instagram specifically are unknown).
- Facebook Reels / Instagram bonus payout tiers by viewer country: only unattributed vendor blogs; nothing citable.
- TikTok-specific CPM by country: not found.
- TikTok's own page listing Creator Rewards countries was not read; third-party lists disagree.

## 5. Whitelist ("only show in") versus blacklist ("hide in")

### Takeaway
Facebook Pages officially support both. Instagram's Minimum age supports a blacklist directly and a whitelist-like setup through the default age. No practitioner source found compares the two; forum walkthroughs describe only the blacklist form.

### Cited Findings
- **[A]** Facebook Page: "Add one or more countries and choose to hide or show your Page to viewers in those countries." — [Facebook Help](https://www.facebook.com/help/778445532225441)
- **[A]** Graph API: `COUNTRY_RESTRICTIONS` takes `restriction_type` of `blacklist` or `whitelist` plus a list of two-letter country codes; no maximum stated (Graph API v27.0). — [Meta developer docs: Page settings](https://developers.facebook.com/docs/graph-api/reference/page/settings)
- **[A]** Instagram: a default age "applied everywhere" plus per-country ages that "only replace the default age for that country". — [Instagram Help](https://help.instagram.com/853772598370828)
- **[A]** Instagram branded content: location restrictions are exclusion-only ("Prevent people in specific countries or regions from seeing this content"). — [Instagram Help](https://help.instagram.com/521368460486230)
- **[C]** Forum method is the blacklist form: add each unwanted country "By country" at age 25. — [BHW 1738923 (snippet)](https://www.blackhatworld.com/seo/unique-trick-to-restrict-chosen-countries-from-viewing-posts-profile-on-instagram.1738923/)

### Inferences
- On Instagram the whitelist-style setup (default 25, lower age for tier-1 countries) needs a handful of entries instead of dozens and covers countries nobody thought to list, but it also removes under-25s in every unlisted country, including mid-priced markets, so it cuts total views harder than a targeted blacklist. For a creator who needs 1,000 views per video, the blacklist of the largest low-priced countries is the less costly form.
- On a Facebook Page a whitelist is a genuine full block of everything else and is simple to set; its documented costs (logged-out invisibility, follower deletion, external sharing limits) apply either way.

### Gaps
- No practitioner preference data. No evidence on which form produces better reach.

## 6. TikTok: no country block; what sets region and first audience; what creators abroad do

### Takeaway
TikTok documents no country restriction for organic posts - its "Audience controls" are an 18+ gate only, and country selection exists only in paid products. TikTok does document that account region is set at sign-up from SIM region or IP, that location is estimated from SIM region, IP and device settings, and that "the country in which the content was published" is a recommendation input. Everything about SIM swaps, proxies and second phones is practitioner or vendor material, and a region change officially requires having actually been in the country.

### Cited Findings
- **[A]** Organic "Audience controls": lets creators limit individual posts, or the whole account, "to people at least 18 years old". Path: Profile > Menu > Settings and privacy > Audience controls > "Age 18 and older"; per video under More options on the post screen. No country option exists in it. — [TikTok Support: Audience controls](https://www.tiktok.com/support/faq_detail?id=7543604770813172280)
- **[A]** "Audience Controls" with country limits is an Ads Manager feature for ads. — [TikTok Ads Help](https://ads.tiktok.com/help/article/about-audience-controls-in-tiktok-ads-manager)
- **[A]** Promote (paid boosting of an organic post) gained location targeting in Feb 2023. Older than 2024. — [TikTok Newsroom, 8 Feb 2023](https://newsroom.tiktok.com/introducing-more-ways-to-boost-your-organic-content-with-promote/?lang=en)
- **[C]** A marketing publication lists "organic geo-targeting" as a verified-business-account feature; no TikTok help page describing it was found. — [Social Media Examiner](https://www.socialmediaexaminer.com/how-to-use-tiktoks-verified-business-account-features-and-local-feed/)
- **[A]** Account region: "When you sign up for a TikTok account, we'll collect information about your location, such as the region of your SIM card or IP address ... We use this information to determine the country or region set on your account." — [TikTok Support: Account region](https://www.tiktok.com/support/faq_detail?id=7543896418571033093)
- **[A]** Changing it: at sign-up, tap the country shown at the bottom of the sign-up screen; afterwards Profile > Menu > Settings and privacy > Account > User Information > Account region. "Once you change your country or region, you may not have the option to change it again." Requirements "may" include: "Have been in the country or region and active on TikTok", meet the minimum age there, settle rewards from the previous region, latest app version. Availability depends on location. — [TikTok Support: Account region](https://www.tiktok.com/support/faq_detail?id=7543896418571033093)
- **[A]** Location estimation: where Location Services are unavailable or switched off, "we will continue to estimate other approximate location information based on your device or network information, such as SIM card region, IP address, and device system settings." — [TikTok Support: Location information on TikTok](https://support.tiktok.com/en/account-and-privacy/account-privacy-settings/location-services-on-tiktok)
- **[A]** For You inputs: "Content information: Sounds, hashtags, number of video views, and the country in which the content was published. User information: Device settings, language preference, location, time zone and day, and device type." "For most users, user interactions ... are generally weighted more heavily than others." New users' first posts shown are "influenced by your location and language settings". — [TikTok Support: How TikTok recommends content](https://support.tiktok.com/en/using-tiktok/exploring-videos/how-tiktok-recommends-content)
- **[A]** App-store country and registration phone number are not named in any of these pages as signals. — [TikTok Support: Account region](https://www.tiktok.com/support/faq_detail?id=7543896418571033093); [TikTok Support: Location information](https://support.tiktok.com/en/account-and-privacy/account-privacy-settings/location-services-on-tiktok)
- **[B]** Vendor tracking data (a TikTok analytics seller; Oct 2025-Aug 2026): median views per TikTok on US accounts 764 (about 9,400 TikToks, 320 accounts) versus Germany 1,249, France 1,178, Italy 1,225, Spain 1,215, UK 928. Share reaching 10K views: US 5.4%, UK 17.3%, Germany 12.2%. US accounts under 1,000 followers: median 706 views. — [viral.app (vendor; published 19 Jun 2025, modified 2 Nov 2026)](https://viral.app/blog/insights/targeting-tiktok-us-audience)
- **[B]** Same dataset: the top commenting country wrote a median 48% of a video's comments across a median 18 countries; the US was the top commenting country on 30% of videos. — [viral.app (vendor)](https://viral.app/blog/insights/targeting-tiktok-us-audience)
- **[C]** What that vendor recommends for creators abroad: a dedicated phone reset with the US as its region, a US SIM or eSIM, a US mobile-network connection rather than a consumer VPN, Location Services off, a US number at sign-up, and at most three accounts per phone warmed one at a time; or simply working with US-resident creators, having a US-based teammate run the phones, or boosting winners to the US as Spark Ads. It rejects a VPN on a normal phone (risk of "shadowban or full ban"), virtual-browser setups and purchased warmed-up accounts, and admits TikTok does not document any warm-up. — [viral.app (vendor)](https://viral.app/blog/insights/targeting-tiktok-us-audience)
- **[C]** Other vendor pages disagree on VPNs: some say a VPN is useless while a foreign SIM is in the phone; others say TikTok flags shared consumer-VPN ranges. Unverified figures throughout. — [VPN To X (vendor)](https://vpntox.com/guides/tiktok-algorithm); [VPN To US (vendor)](https://vpntous.com/guides/how-tiktok-knows-your-location)
- **[C]** Claim that a later region change does not reset where content is tested: "that historical data still influences where your content gets tested first". — [DEV Community post](https://dev.to/vietnam/does-changing-your-tiktok-region-help-videos-reach-the-right-country-1lep)
- **[A]** US restructuring: TikTok USDS Joint Venture LLC announced 23 Jan 2026. It "will retrain, test, and update the content recommendation algorithm on U.S. user data"; "Interoperability enables the Joint Venture to provide U.S. users with a global TikTok experience", "ensuring U.S. creators can be discovered and businesses can operate on a global scale". The statement does not say how US feeds treat videos from non-US accounts. — [TikTok Newsroom, 23 Jan 2026](https://newsroom.tiktok.com/announcement-from-the-new-tiktok-usds-joint-venture-llc?lang=en)
- **[B]** Reporting: no new app for US users; critics warn domestic content could crowd out international content over time; an expert noted possible short-term tuning effects such as reduced reach. — [TechCrunch, 30 Dec 2025](https://techcrunch.com/2025/12/30/heres-whats-you-should-know-about-the-us-tiktok-deal); [Digiday](https://digiday.com/marketing/tiktoks-confirmed-u-s-deal-still-leaves-unanswered-questions)

### Inferences
- The premise "no public per-country block for organic TikTok posts" is confirmed: the only organic audience control is age 18+, and country selection is paid-only (Promote, Spark Ads, Ads Manager).
- Three officially acknowledged levers decide where a TikTok is first shown: the account's region (fixed at sign-up from SIM/IP), the country the video is published from, and the device's settings/language. A creator in Europe/MENA posting from a local SIM and IP is, by TikTok's own description, publishing "in" that country.
- Presenting a location the creator is not in conflicts with the stated condition for a region change ("have been in the country or region"). Reported consequences in practitioner sources are reduced distribution or bans; none is quantified.
- The vendor dataset cuts against the assumption that a US-region account is the easy route to 1,000 views: its US median (764) is below every European market listed, and below the 1,000-view payout line. A UK or Western-European account may clear the view threshold more often while still counting as tier 1 for briefs that accept the UK/Western Europe.
- After January 2026 the US recommendation model is trained on US user data under a separate entity. Whether that lowers the reach of non-US accounts into US feeds is unknown; the official text only promises US users a "global experience".

### Gaps
- Removing the SIM entirely, device-language-only changes, and app-store country: no evidence found either way (Reddit and BHW threads on this were unreachable).
- No independent measurement of ban or reach-suppression rates for any location-masking method.
- No official statement on how the US joint venture's model ranks content published outside the US.
- Whether TikTok Shop / ad "audience location" settings touch organic distribution: no source says they do; none says explicitly that they do not.

## 7. Facebook: Page country and age restrictions, profiles, post-level limits

### Takeaway
Facebook Pages have a real, documented country restriction (show-only or hide, any number of countries) and an age restriction, both under Settings > Followers and public content, desktop only. They carry documented side effects. Profiles in professional mode have no documented equivalent.

### Cited Findings
- **[A]** Path (read 1 Dec 2026): log in > profile photo (top right) > See all profiles > switch into the Page > Page's profile picture > **Settings & privacy** > **Settings** > left menu **Followers and public content** > **Country restrictions** > **Edit** > "Add one or more countries and choose to hide or show your Page to viewers in those countries" > Save. Age: same menu > **Age Restrictions** > select the age group > Save. Requires Facebook access with full control. — [Facebook Help: Add or edit country and age restrictions for your Page](https://www.facebook.com/help/778445532225441)
- **[A]** Effect: "When you add restrictions, only people who meet the requirements will see your Page. Anyone who likes your Page but doesn't fit the requirements will be deleted." Also: "You may not be able to share posts to external sites" and "You and others won't be able to see your Page when logged out of Facebook." — [Facebook Help](https://www.facebook.com/help/778445532225441)
- **[A, machine-generated]** The Help Center's "Meta AI support assistant" summary adds that this must be done on a computer; the article itself only gives desktop-style steps. — [Facebook Help Center search result](https://www.facebook.com/help/search/?q=page%20country%20restrictions)
- **[A]** API equivalents: `COUNTRY_RESTRICTIONS` (blacklist or whitelist + country codes) and `AGE_RESTRICTIONS` (Public, 17+, 18+, 19+, 21+, 24+, Alcohol-Related); reading Page settings is marked as supported for the New Page Experience. — [Meta developer docs (Graph API v27.0)](https://developers.facebook.com/docs/graph-api/reference/page/settings)
- **[B]** Third-party API vendor: direct settings link uses `tab=followers_and_public_content&setting_id=country_restrictions`; Page-level restrictions override any per-post country targeting - users in a restricted country "won't see your content even if you include their country in your post targeting". — [Ayrshare docs](https://www.ayrshare.com/docs/help-center/technical-support/facebook-page-country-restrictions)
- **[B]** Post-level limits: after enabling "Audience Optimization for Posts", a Page post can be given a "Restricted Audience" by age and location (countries, regions, cities, postal codes), separate from News Feed targeting. Menu labels are from the classic Pages interface (article from 2018, updated 1 Mar 2025) and may not match the current one; Reels are not discussed. — [Jon Loomer](https://www.jonloomer.com/restrict-facebook-audience/)
- **[A]** Facebook's help page links to an official article on limiting the audience of individual Page posts. — [Facebook Help](https://www.facebook.com/help/778445532225441)
- **[C]** Profiles: forum users say personal profiles have no option to block countries ("That feature is only available for Facebook Pages"); one reply claims professional mode offers a workaround through "advanced audience settings", contradicted by other replies and unsupported by any official page. — [BHW thread "How to block certain countries from seeing your fb profile posts ?" (snippets)](https://www.blackhatworld.com/seo/how-to-block-certain-countries-from-seeing-your-fb-profile-posts.1833934/latest)
- **[A]** Help Center article titles indicate Facebook also deals with manager location on Pages: "About country locations on Facebook Page posts" and "Why Facebook asks for location from people who manage Pages" ("People who manage Pages will need to confirm their country location or turn on Location Services"). Only titles and one-line descriptions were read. — [Facebook Help Center search results](https://www.facebook.com/help/search/?q=page%20country%20restrictions)

### Inferences
- A Facebook Page is the one place among the three platforms where "only visible in US/UK/CA/AU/..." can be set as a true whitelist for ordinary content. Since the restriction governs who can see the Page at all, it should cover the Page's Reels too, but no source states that for Reels in so many words.
- The follower-deletion rule makes this something to set before a Page has followers.
- A creator managing a Page from outside the target country may be asked to confirm location, and Page posts can carry a country location - parallel to Instagram's country label.

### Gaps
- No explicit official or tested statement that Page country restrictions apply to Reels distribution in the Reels feed.
- The official post-level audience article was not readable; current labels for post-level restriction in the new Pages experience and Meta Business Suite are unconfirmed, as is whether it works for Reels.
- Professional-mode profiles: no official confirmation either way (an official comparison article "Facebook Pages and profiles with pro mode" exists but was not read).
- How profile location, IP and language shape Facebook's initial distribution: nothing citable found.
- No evidence on reach effects of restricting a Page.

## 8. Content-side levers for steering geography: what is acknowledged or evidenced

### Takeaway
TikTok officially names language preference, location, device settings, sounds, hashtags and country of publication as inputs (all weighted below viewer interactions). Instagram's official material names only an attached location tag among content signals and says nothing about geography. Everything else - English on-screen text, US audio, US posting hours, engaging with US accounts, who the first followers are - is folklore with anecdotal support at best.

### Cited Findings
- **[A]** TikTok: sounds, hashtags and "the country in which the content was published" are content inputs; "device settings, language preference, location, time zone and day, and device type" are user inputs; interactions weigh more. — [TikTok Support](https://support.tiktok.com/en/using-tiktok/exploring-videos/how-tiktok-recommends-content)
- **[A]** TikTok: suggested location tags are based on "popularity, proximity (current or past), and content from your post (such as text, images, or hashtags featured in your video)", and location information is used to "recommend relevant content to you, including content that may relate to a location near you". — [TikTok Support: Location information](https://support.tiktok.com/en/account-and-privacy/account-privacy-settings/location-services-on-tiktok)
- **[A]** Instagram (2023 ranking explainer; older than 2024): content signals include "when it was posted, how long it is if it's a video, and what location, if any, was attached to it". — [Instagram: Ranking Explained](https://about.instagram.com/blog/announcements/instagram-ranking-explained)
- **[A]** Meta's Reels chaining system page lists length, similarity to other reels and match to what the viewer interacts with; it does not mention location, language or country. — [Meta Transparency Center](https://transparency.meta.com/features/explaining-ranking/ig-reels-chaining/)
- **[A]** Meta rolled out Reels translation, dubbing and lip sync into more languages, including several Indian languages (Nov 2025). — [Meta Newsroom, Nov 2025](https://about.fb.com/news/2025/11/instagram-empowers-creators-to-go-global-with-local-voice-translations-and-fonts/)
- **[C]** Third-party claim that Instagram applies translations automatically, making Reels eligible for international non-follower distribution. Not confirmed by Meta. — [SocialPilot](https://www.socialpilot.co/de/blog/instagram-reels-algorithm)
- **[B]** Reporting on Mosseri (Dec 2025): a post is typically shown to a limited initial audience so Instagram can assess the response. — [exchange4media](https://www.exchange4media.com/digital-news/how-instagram-ranks-posts-adam-mosseri-explains-the-algorithm-150488.html)
- **[C]** Forum checklist for a US audience: English-only videos with burned-in English captions, US trending audio, US-specific hashtags or geotags, posting during US peak hours, engaging with US-based accounts, getting early engagement from US users; one commenter says text-heavy English content moved an account's audience toward the US. — [BHW 1823801 (snippets)](https://www.blackhatworld.com/seo/why-are-my-reels-getting-mostly-indian-traffic-instead-of-us-traffic.1823801/); [BHW 1803019 (snippet)](https://www.blackhatworld.com/seo/this-is-how-you-limit-your-videos-from-going-viral-in-india-mexico-turkey-etc.1803019/)
- **[C]** Vendor version of the same list with specific hours (11 AM-1 PM and 7-9 PM EST); cites no source for any claim about Meta's systems, including that IP is "the primary signal". — [VPN To US (vendor)](https://vpntous.com/creators/instagram)
- **[C]** First followers: forum speculation that purchased or panel followers from India/Southeast Asia skew later distribution. — [BHW 1823801 (snippet)](https://www.blackhatworld.com/seo/why-are-my-reels-getting-mostly-indian-traffic-instead-of-us-traffic.1823801/)
- **[B]** TikTok vendor dataset: commenters come from a median of 18 countries per video, with one country supplying about half - geographic concentration is the norm, not an anomaly. — [viral.app (vendor)](https://viral.app/blog/insights/targeting-tiktok-us-audience)

### Inferences
- On TikTok, language, sounds, hashtags and where the video is published from are legitimately usable levers because TikTok lists them; their weight is explicitly secondary to how viewers respond.
- On Instagram the only officially named content-side geographic signal is the location tag, and only in a 2023 document. Spoken language plausibly matters through who watches to the end, but that is inference, not documentation.
- Meta's translation features work against a creator trying to keep reels out of India: content made eligible in Hindi and other Indian languages gains reach there. If the account has a translation toggle, leaving it off is consistent with the goal.
- Posting-time alignment, audio choice and engaging with target-country accounts have no data behind them in the sources found.

### Gaps
- No controlled evidence for any content-side lever on Instagram or Facebook.
- Whether Meta's Reels translation is on by default or opt-in for a given account in late 2026, and where the toggle sits: not established.
- No official Instagram statement on viewer or creator country as a ranking input; the main Reels system card page returned "not available".

## 9. How to verify the result

### Takeaway
Instagram shows top countries per account and per reel once 100+ accounts are reached (follower locations need 100 followers). TikTok shows viewer locations in its analytics; no official threshold was found. Facebook's equivalent could not be documented. Campaigns that check geography ask for 30-50% tier-1 views, typically proven with a per-video analytics screen recording about 48 hours after posting.

### Cited Findings
- **[A]** Instagram: insights are available per reel ("View insights") and per account, over preset or custom timeframes within the past 90 days. "Viewers" includes "top countries, top cities, top age ranges and gender breakdown". "To view audience demographics, use preset timeframes and reach over 100 accounts. If you can't see audience demographics for Last 7 days, you can try choosing a longer preset timeframe such as Last 30 days". Follower trends, including "Top locations of your followers", need "at least 100 followers". Metrics are "estimated and in-development". — [Instagram Help: About Instagram insights](https://help.instagram.com/788388387972460)
- **[B]** TikTok: analytics has a Viewers tab with a Locations section listing top countries and regions; descriptions come from third-party guides and describe it as account-wide. — [Sprout Social](https://sproutsocial.com/insights/tiktok-analytics/); [Buffer](https://buffer.com/library/tiktok-analytics/)
- **[B]** Proof format in clipping: analytics screen recording about 48 hours after posting (template placeholder); video-specific analytics showing watch time, view graphs and locations. — [Content Rewards](https://contentrewards.com/articles/clipping-campaign-brief-template); [Campaign doc (Google Docs export)](https://docs.google.com/document/d/16vMADS6pL2pyb5MHYaOV6b68DvtG8qL13P2HP9ANK3o/export?format=pdf)
- **[C]** Thresholds quoted: 30%+ tier-1 ("most campaigns", vendor); 40% from US/UK/CA/AU (platform template placeholder); over 50% tier-1 (one campaign, per a YouTuber); "50%+ from the target market" (VPN vendor, which also calls under 5% US a problem and advertises 80-95%). — [FindClout pricing post (vendor, snippet)](https://findclout.com/blog/clipping-campaign-pricing); [Content Rewards](https://contentrewards.com/articles/clipping-campaign-brief-template); [Recapio digest (snippet; site closed)](https://recapio.com/digest/clipping-content-is-a-scam-my-whop-experience-by-shlok-khurana); [VPN To US (vendor)](https://vpntous.com/creators/instagram)
- **[C]** A vendor network says it grades each page's city- and country-level audience breakdown before admitting it, rather than relying on self-reported geography after a campaign. — [FindClout (vendor)](https://findclout.com/blog/tier-1-audience-clipping)
- **[B]** Reference point for what "normal" looks like: a US creator with 80%+ US followers still saw 35% India / 11% US on one viral Trial Reel; a forum commenter notes US-based accounts routinely get some India/Mexico viewers. — [Threads post (snippet)](https://www.threads.com/@travel.keeper/post/DWWJl2Ajvhp/so-is-there-a-trick-to-getting-your-trial-reels-shown-to-people-in-your-country); [BHW 1823801 (snippet)](https://www.blackhatworld.com/seo/why-are-my-reels-getting-mostly-indian-traffic-instead-of-us-traffic.1823801/)

### Inferences
- A new Instagram account can first check its country split after its content reaches 100 accounts - in practice after the first reel or two - using a 30-day preset if the 7-day view is empty. That is the earliest point at which the effect of any restriction can be measured.
- A working target consistent with the briefs found is 40-50% of views from the brand's named countries per video; 30% is the floor quoted by one vendor. There is no platform-defined "healthy" figure.
- Because proof is per video, the country split has to hold on each reel, not just on the account average.

### Gaps
- TikTok's official analytics article was not reachable; minimum followers/views before Locations appears, and whether a per-video country split is shown, are unconfirmed.
- Facebook: where Professional dashboard / Meta Business Suite shows audience countries, and any threshold, were not found.
- No benchmark dataset of tier-1 share by account type.
