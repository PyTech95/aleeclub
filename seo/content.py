"""Content for the aleeclub.io SEO pages.

Edit text here, then run:  python3 seo/build.py
Rules (to stay clear of Google's doorway-page policy):
  * every city page must keep its own intro, scene and FAQ text, never copy one city's text to another
  * only add a city page when Alee Club really auditions there (or serves it as the nearest centre)
  * never invent dates, venues or fees: live dates come from the Alee Club API at page load
"""

SITE = "https://aleeclub.io"
APP_EVENTS = "https://app.aleeclub.online/events"
APP_EVENT = "https://app.aleeclub.online/event/"
API = "https://api.aleeclub.online/api"
PHONE = "+91-9811126746"
WA = "919811126746"
EMAIL = "alee_club97@yahoo.co.in"
# Office address as on Alee Club's Google Business listing (Google Maps, checked 2026-12-12)
ADDRESS = {"street": "E-3/4, Sector 7, Rohini, near Rohini West Metro Station", "city": "New Delhi", "pin": "110085", "region": "Delhi"}
SEASON = "2026"
GA4_ID = "G-Q69QS42FZY"  # Google Analytics 4, account "Alee Club" (rajeev.pytech@gmail.com)

ZONES = {"north": "North", "west": "West", "east": "East", "south": "South"}

# ---------------------------------------------------------------- audition types
TYPES = [
    {
        "slug": "miss-mr-teen-india",
        "name": "Miss & Mr Teen India auditions",
        "short": "Teen pageant",
        "age": "13 to 19 years",
        "title": "Miss & Mr Teen India 2026 Auditions & Registration | Alee Club",
        "desc": "Register for Miss & Mr Teen India 2026, India's oldest teen pageant since 1997. City auditions for boys and girls aged 13 to 19, 10-day grooming and a grand finale in Delhi.",
        "h1": "Miss & Mr Teen India 2026 auditions",
        "lead": "The flagship Alee Club contest for boys and girls aged 13 to 19. An I.Q. and personality contest, held in awareness of HIV/AIDS, on stage every year since 1997.",
        "body": [
            ("What the contest is", "Miss & Mr Teen India is not a looks-only beauty contest. Jury members score personality, general awareness, communication, stage presence and talent. Every finalist becomes an ambassador for HIV/AIDS awareness in their school and city, which is why the contest is called an I.Q. and personality contest."),
            ("How the season works", "City auditions are held zone by zone across North, West, East and South India. Shortlisted teens join ten days of grooming with Rampguru Sambita Bose on ramp walk, expressions, diction, posture, I.Q. and confidence, then walk the grand finale stage in Delhi before a celebrity jury and the national media."),
            ("What winners go on to do", "Title holders and finalists have gone on to TV serials such as Taarak Mehta Ka Ooltah Chashmah and Yeh Rishta Kya Kehlata Hai, Kannada and Odia films, T-Series music videos, national ad campaigns and Femina Miss India. The Wall of Fame lists every Miss and Mr Teen India since 1997."),
        ],
        "who": ["Boys and girls aged 13 to 19 on the date of the audition", "No height bar for the first round", "Students from any school or board, any city in India", "Parent or guardian consent is required for under-18s"],
        "faq": [
            ("What is the age limit for Miss Teen India 2026?", "Miss and Mr Teen India is open to teenagers aged 13 to 19. Young adults from 19 to 28 can try the Alee Club State Pageant or Miss India, and younger children can apply for Little Stars."),
            ("Is there a registration fee for Miss & Mr Teen India?", "Yes, there is an audition fee. The current fee and any early-bird offer are shown on each event in the Alee Club app before you pay, and payment is made securely online."),
            ("Where is the Miss & Mr Teen India grand finale held?", "The grand finale is held in Delhi, where Alee Club staged its first pageant at Talkatora Stadium in 1997."),
        ],
    },
    {
        "slug": "modelling",
        "name": "Modelling auditions",
        "short": "Modelling",
        "age": "Kids, teens and young adults",
        "title": "Modelling Auditions in India 2026 for Teens & Freshers | Alee Club",
        "desc": "Modelling auditions for teenagers and freshers across India. Learn ramp walk, posing and grooming, build a portfolio and get seen by brands through Alee Club contests.",
        "h1": "Modelling auditions for teens and freshers",
        "lead": "Want to start modelling but have no portfolio and no contacts? Alee Club auditions are built for first-timers. You learn the ramp, the camera and the confidence first, then you get seen.",
        "body": [
            ("Why start with a pageant", "Most fresh faces are turned away by agencies because they have no ramp experience and no photographs. An Alee Club audition gives you both: grooming sessions on ramp walk, posture and expressions, a professional shoot during the season, and a stage with designers, photographers and casting people in the audience."),
            ("What our alumni model for", "Alee Club finalists have modelled for Veet, Streax, Mamaearth, Santoor, Honda Activa, Reebok and Lee, walked fashion weeks in Delhi and Dehradun, and shot e-commerce catalogues. Many started with no experience at all."),
            ("What we look for", "Confidence, a clear voice, discipline and willingness to learn count more than height or a perfect face. The first round has no height bar. Bring yourself, a simple outfit and a smile."),
        ],
        "who": ["Teens 13 to 19 through Miss & Mr Teen India", "Young adults 19 to 28 through the State Pageant and Miss India", "Married women through Mrs India", "Children through Little Stars, with a parent"],
        "faq": [
            ("Do I need a portfolio for a modelling audition?", "No. Two or three clear phone photos, one close-up and one full-length, in natural light are enough to apply. Professional shoots happen during the season."),
            ("Is there a height requirement for modelling auditions?", "Not for the first round of Alee Club auditions. The State Pageant has no height bar at all."),
            ("Can I start modelling at 13?", "Yes. Miss & Mr Teen India starts at 13, with consent from a parent or guardian."),
        ],
    },
    {
        "slug": "acting",
        "name": "Acting auditions",
        "short": "Acting",
        "age": "Teens and young adults",
        "title": "Acting Auditions for Teens & Freshers 2026: Films, TV, Web Series | Alee Club",
        "desc": "Acting auditions for teenagers and freshers who want to get into TV serials, films and web series. Alee Club alumni act in Taarak Mehta, Yeh Rishta Kya Kehlata Hai and more. Register now.",
        "h1": "Acting auditions for teens and freshers",
        "lead": "Alee Club is not a casting agency, and we will never promise you a role. What we give you is training, a real stage and a title that casting directors notice. That is how our alumni reached TV, films and OTT.",
        "body": [
            ("From our stage to the screen", "Adwitya Verma (Miss Teen India 2014) plays Dolly Sharma in Taarak Mehta Ka Ooltah Chashmah. Rishabh Jaiswal (Teen India 2019) played Krish Bansal in Yeh Rishta Kya Kehlata Hai. Haris Naik (Alee Club 2022) acted in Nadaaniyan and Pushpa Impossible. Punya Mehta, Kshitij Punia and Ranveer Singh Malik moved into films and TV too."),
            ("What the training covers", "Expressions, dialogue delivery and diction, camera awareness, stage fear, and personality grooming, during ten days with Rampguru Sambita Bose. Mukul Phate, an Alee Club mentor since 2009, wrote the acting manual Leela."),
            ("Beware of fake auditions", "Real auditions never ask you to pay to be 'selected' for a role, never ask for private photos, and never ask you to meet alone in a hotel. Read our guide on spotting fake auditions before you send money to anyone."),
        ],
        "who": ["Teens 13 to 19 through Miss & Mr Teen India", "Young adults 19 to 28 through the State Pageant", "Children through Little Stars, with a parent"],
        "faq": [
            ("Does Alee Club cast for films or web series?", "No. Alee Club runs pageants and grooming. Our titles and training help casting directors notice you, and many alumni found roles that way, but we never sell roles."),
            ("Can a teenager with no experience audition?", "Yes. Most participants have never faced a camera before. The audition checks confidence and communication, not past work."),
            ("Is acting training included?", "Shortlisted participants get ten days of grooming that covers expressions, diction and camera confidence."),
        ],
    },
    {
        "slug": "kids",
        "name": "Kids auditions (Little Stars)",
        "short": "Kids",
        "age": "Children, with a parent",
        "title": "Kids Auditions 2026: Child Modelling & Talent (Little Stars) | Alee Club",
        "desc": "Little Stars kids auditions by Alee Club: child modelling, ramp and talent for children with parent consent. Safe, supervised and open across India. Apply in the Alee Club app.",
        "h1": "Little Stars kids auditions",
        "lead": "A safe, supervised stage for children who love the camera, the ramp or performing. Every child is accompanied by a parent or guardian at every step.",
        "body": [
            ("Safety first", "A parent or guardian must apply, give written consent and stay with the child at the audition and during every session. Alee Club never asks for a child's photos to be sent privately or for a meeting without a parent."),
            ("What children do", "A short ramp walk, an introduction and an optional talent such as dance, singing, poetry or mimicry. The aim is confidence and fun, not pressure."),
            ("Why parents choose Alee Club", "Twenty-eight seasons of running youth contests, a Limca Book of Records holder, and a director, Rampguru Sambita Bose, who participants describe as caring like a mother."),
        ],
        "who": ["Children applying through a parent or guardian", "Parent consent and presence at every step", "Any city in India"],
        "faq": [
            ("How do I register my child for a kids audition?", "A parent signs in to the Alee Club app, opens the Little Stars event and fills in the child's details with consent. You can also send us the details on WhatsApp from this page."),
            ("Does my child need modelling experience?", "No. Children are judged on confidence and enthusiasm, not experience."),
            ("Can the parent stay with the child?", "Yes, and it is mandatory. A parent or guardian stays with the child throughout."),
        ],
    },
    {
        "slug": "miss-india",
        "name": "Miss India & Mr India auditions",
        "short": "Miss India",
        "age": "Young adults",
        "title": "Alee Club Miss India & Mr India 2026 Auditions | Registration Open",
        "desc": "Audition for Alee Club Miss India, Mr & Miss India and the State Pageant (19 to 28, no height bar). A launch pad into modelling, acting and the glamour industry.",
        "h1": "Miss India, Mr India and State Pageant auditions",
        "lead": "For young adults who want to enter the entertainment and glamour industry. Three contests, one stage, and the Alee Club grooming that has shaped finalists since 1997.",
        "body": [
            ("Alee Club Miss India", "A platform for young women who want to enter fashion, lifestyle and entertainment, with a strong focus on personality, teamwork and public speaking."),
            ("Mr & Miss India", "A national contest that brings young men and women from every corner of India to one stage."),
            ("Alee Club State Pageant", "For ages 19 to 28 with no height bar, held state by state in Rajasthan, Bihar, Chandigarh, Madhya Pradesh, West Bengal, Maharashtra, Punjab, Uttar Pradesh, Delhi and Gujarat. A star-studded launch pad for modelling and acting."),
        ],
        "who": ["Young adults, usually 19 to 28", "No height bar for the State Pageant", "Unmarried participants for Miss India (married women can enter Mrs India)"],
        "faq": [
            ("Is Alee Club Miss India the same as Femina Miss India?", "No. Alee Club Miss India is Alee Club's own contest. Some Alee Club alumni, such as Stefy Patel and Anshu Sisodia, later became Femina Miss India finalists."),
            ("What is the age limit for the State Pageant?", "19 to 28 years, with no height bar."),
            ("Which states hold the State Pageant?", "Rajasthan, Bihar, Chandigarh, Madhya Pradesh, West Bengal, Maharashtra, Punjab, Uttar Pradesh, Delhi and Gujarat."),
        ],
    },
    {
        "slug": "mrs-india",
        "name": "Mrs India auditions",
        "short": "Mrs India",
        "age": "Married women",
        "title": "Mrs India 2026 Auditions for Married Women | Alee Club Pageant",
        "desc": "Alee Club Mrs India 2026: a pageant for married women who never stopped dreaming. City auditions, grooming and a grand finale. Register online.",
        "h1": "Mrs India auditions for married women",
        "lead": "Marriage, children or a career break do not end a dream. Mrs India celebrates the confidence, grace and talent of women who are ready for their moment on stage.",
        "body": [
            ("Who it is for", "Married women who want to rebuild confidence, try modelling, or simply live the experience of a grand stage, whatever their background or profession."),
            ("Grooming", "Sessions on ramp walk, posture, styling, communication and stage presence, guided by the Alee Club team that has run pageants since 1997."),
            ("Beyond the crown", "Finalists join Alee Club's social campaigns, including HIV/AIDS awareness on 1 December, and many go on to modelling and anchoring work."),
        ],
        "who": ["Married women", "Any city in India", "No prior modelling experience needed"],
        "faq": [
            ("Who can participate in Mrs India?", "Married women. The current age range and fee are shown on the Mrs India event in the Alee Club app."),
            ("Do I need experience to enter Mrs India?", "No. Grooming is part of the season."),
            ("How do I register for Mrs India 2026?", "Open the Mrs India event in the Alee Club app, or send us your details on WhatsApp from this page."),
        ],
    },
]

# ---------------------------------------------------------------- cities
# tier: how we describe the city (metro / tier 1 / tier 2). nearby: tier 2/3 towns this centre serves.
CITIES = [
    {
        "slug": "delhi", "name": "Delhi", "state": "Delhi NCR", "zone": "north", "tier": "Metro", "lat": 28.6139, "lng": 77.2090,
        "lang": "Hindi, English and Punjabi",
        "nearby": ["Gurugram", "Noida", "Greater Noida", "Ghaziabad", "Faridabad", "Sonipat", "Panipat", "Karnal", "Rohtak", "Meerut", "Agra", "Mathura", "Aligarh", "Gwalior", "Rewari"],
        "keywords": ["audition in Delhi", "audition in Delhi NCR", "modelling audition in Delhi", "audition in Delhi for child artist", "audition in Delhi for acting"],
        "intro": [
            "Delhi is where Alee Club began. The very first Miss & Mr Teen India was staged at Talkatora Stadium in 1997, and every season since has ended with a grand finale in the capital.",
            "If you live anywhere in Delhi NCR, from Gurugram and Noida to Ghaziabad and Faridabad, you are auditioning on home ground, close to the team, the grooming sessions and the finale stage.",
        ],
        "scene_title": "Why Delhi matters for a modelling or acting start",
        "scene": "Delhi is India's fashion capital for designers and fashion weeks, and NCR hosts a steady flow of ad films, music videos and brand shoots. Alee Club alumni from Delhi have walked fashion weeks and fronted campaigns; Pratyaksha Arora, Miss Teen India 2010, was felicitated by the Delhi Chief Minister and later shot Honda Activa and Women's Premier League campaigns.",
        "tips": "Metro access makes Delhi auditions easy to reach. Plan for traffic on audition day and arrive 30 minutes early with a parent if you are under 18.",
        "faq": [
            ("Where are Alee Club auditions held in Delhi?", "The venue is shared with registered participants before the audition date. The Alee Club office is at E-3/4, Sector 7, Rohini, near Rohini West Metro Station, New Delhi 110085, so Delhi usually has the most audition dates in a season."),
            ("I live in Gurugram or Noida. Should I choose Delhi?", "Yes. The Delhi audition covers the whole NCR, including Gurugram, Noida, Greater Noida, Ghaziabad and Faridabad."),
        ],
    },
    {
        "slug": "mumbai", "name": "Mumbai", "state": "Maharashtra", "zone": "west", "tier": "Metro", "lat": 19.0760, "lng": 72.8777,
        "lang": "Hindi, Marathi and English",
        "nearby": ["Thane", "Navi Mumbai", "Kalyan", "Dombivli", "Vasai-Virar", "Mira-Bhayandar", "Panvel", "Bhiwandi", "Palghar", "Nashik"],
        "keywords": ["audition in Mumbai", "modelling auditions in Mumbai", "kids audition in Mumbai", "acting audition in Mumbai for teenager"],
        "intro": [
            "Mumbai is where most Indian films, TV serials, OTT shows and ad films are made, and where Alee Club alumni have built some of their best-known careers.",
            "The Mumbai audition brings Miss & Mr Teen India and Alee Club's other contests to teens and young adults across the Mumbai Metropolitan Region, from Thane and Navi Mumbai to Kalyan and Vasai-Virar.",
        ],
        "scene_title": "From an Alee Club title to Mumbai's sets",
        "scene": "Adwitya Verma, Miss Teen India 2014, plays Dolly Sharma in Taarak Mehta Ka Ooltah Chashmah. Rishabh Jaiswal, Teen India 2019, played Krish Bansal in Yeh Rishta Kya Kehlata Hai and appeared in Kundali Bhagya and Anupamaa. These are Mumbai-made shows, and both started on an Alee Club stage.",
        "tips": "Mumbai has more open casting calls than any other city, and more fake ones too. Never pay anyone who promises a role; read our fake-audition guide first.",
        "faq": [
            ("Is the Mumbai audition the same contest as Delhi?", "Yes. Every city audition feeds into the same national Miss & Mr Teen India season and the grand finale in Delhi."),
            ("I live in Thane or Navi Mumbai. Which city should I pick?", "Pick Mumbai. The Mumbai audition covers the whole MMR."),
        ],
    },
    {
        "slug": "kolkata", "name": "Kolkata", "state": "West Bengal", "zone": "east", "tier": "Metro", "lat": 22.5726, "lng": 88.3639,
        "lang": "Bengali, Hindi and English",
        "nearby": ["Howrah", "Hooghly", "Barasat", "Durgapur", "Asansol", "Bardhaman", "Kharagpur", "Haldia", "Siliguri", "Guwahati", "Agartala"],
        "keywords": ["audition in Kolkata", "modelling audition in Kolkata", "acting audition in Kolkata", "audition in Kolkata for Bengali serial"],
        "intro": [
            "Kolkata has one of India's richest film and theatre traditions, and it is the Alee Club audition centre for West Bengal and the North East.",
            "Teens and young adults from Howrah, Durgapur, Asansol, Siliguri and as far as Guwahati and Agartala audition in Kolkata for Miss & Mr Teen India and the West Bengal State Pageant.",
        ],
        "scene_title": "Tollygunge, Bengali serials and the Kolkata stage",
        "scene": "Kolkata's Tollygunge studios make Bengali films and a large share of Bengali TV serials, and the city's theatre groups train some of India's finest actors. A pageant title and stage training give Bengali teens a confident start when they face these auditions. West Bengal is also one of the states where Alee Club holds its State Pageant for ages 19 to 28.",
        "tips": "If you speak Bengali, you may introduce yourself in Bengali at the audition. The jury values clear, confident communication in any language.",
        "faq": [
            ("Can I speak in Bengali at the Kolkata audition?", "Yes. You can introduce yourself in Bengali, Hindi or English. Confidence matters more than the language."),
            ("Do you audition in the North East?", "North East participants currently audition in Kolkata or online through the Alee Club app."),
        ],
    },
    {
        "slug": "bengaluru", "name": "Bengaluru", "state": "Karnataka", "zone": "south", "tier": "Metro", "lat": 12.9716, "lng": 77.5946,
        "lang": "Kannada, English, Hindi and Tamil",
        "nearby": ["Mysuru", "Mangaluru", "Hubballi-Dharwad", "Belagavi", "Tumakuru", "Davanagere", "Hosur", "Chennai", "Coimbatore", "Kochi", "Thiruvananthapuram"],
        "keywords": ["audition in Bengaluru", "audition in Bangalore", "modelling auditions in Bangalore", "kids audition in Bangalore", "modelling for kids in Bangalore"],
        "intro": [
            "Bengaluru, also searched as Bangalore, is Alee Club's audition centre for Karnataka, and for Tamil Nadu and Kerala until those states get their own dates.",
            "It is a city of students and young professionals, which is why the Bengaluru audition draws teens from Mysuru, Mangaluru and Hubballi as well as Chennai, Coimbatore and Kochi.",
        ],
        "scene_title": "Kannada cinema and Bengaluru's fashion scene",
        "scene": "Two Alee Club alumni found their way into Kannada cinema: Simran Sanjay, runner-up in 2019, became a Kannada film actress and the face of an Amul Chocolate ad, and Akansha Sharma, Miss Teen India 2014, acted in the Kannada film Trivikrama. Bengaluru is also a hub for e-commerce and fashion catalogue shoots, which hire fresh faces constantly.",
        "tips": "Many Bengaluru participants are engineering and degree students. Audition days are planned so that you can attend without missing a full week of college.",
        "faq": [
            ("Is the audition in Bangalore and Bengaluru the same?", "Yes, Bengaluru and Bangalore are the same city."),
            ("I live in Chennai or Kochi. Where should I audition?", "Choose Bengaluru, the nearest Alee Club centre in the South after Hyderabad, or apply online through the app."),
        ],
    },
    {
        "slug": "hyderabad", "name": "Hyderabad", "state": "Telangana", "zone": "south", "tier": "Metro", "lat": 17.3850, "lng": 78.4867,
        "lang": "Telugu, Hindi, Urdu and English",
        "nearby": ["Secunderabad", "Warangal", "Karimnagar", "Nizamabad", "Khammam", "Vijayawada", "Visakhapatnam", "Guntur", "Kurnool", "Tirupati"],
        "keywords": ["audition in Hyderabad", "modelling audition in Hyderabad", "acting audition in Hyderabad", "film audition in Hyderabad"],
        "intro": [
            "Hyderabad is home to the Telugu film industry and to Ramoji Film City, one of the largest film studio complexes in the world. It is Alee Club's audition centre for Telangana and Andhra Pradesh.",
            "Teens from Secunderabad, Warangal, Vijayawada, Visakhapatnam and Tirupati audition here for Miss & Mr Teen India and Alee Club's other contests.",
        ],
        "scene_title": "Why Hyderabad teens start with a pageant",
        "scene": "Telugu cinema, Telugu TV and a fast-growing ad and digital content scene make Hyderabad one of the busiest places in India for new faces. A title, grooming and a stage portfolio help a young actor or model stand out when they walk into a casting office for the first time.",
        "tips": "Hindi is not required. You can introduce yourself in Telugu, Urdu, Hindi or English.",
        "faq": [
            ("I live in Vijayawada or Visakhapatnam. Is Hyderabad my audition city?", "Yes. Hyderabad is the Alee Club centre for both Telangana and Andhra Pradesh."),
            ("Can I speak Telugu at the audition?", "Yes. Speak in the language you are most confident in."),
        ],
    },
    {
        "slug": "lucknow", "name": "Lucknow", "state": "Uttar Pradesh", "zone": "north", "tier": "Tier 1", "lat": 26.8467, "lng": 80.9462,
        "lang": "Hindi, Urdu and English",
        "nearby": ["Barabanki", "Sitapur", "Rae Bareli", "Unnao", "Hardoi", "Ayodhya", "Sultanpur", "Gonda", "Bahraich", "Lakhimpur Kheri", "Prayagraj", "Varanasi", "Gorakhpur"],
        "keywords": ["audition in Lucknow", "acting audition in Lucknow", "modeling audition in Lucknow", "film audition in Lucknow", "web series audition in Lucknow", "tv serial audition in Lucknow"],
        "intro": [
            "Lucknow has become one of North India's favourite shooting locations, and its teens are searching for auditions more than ever. Alee Club's Lucknow audition is the centre for central and eastern Uttar Pradesh.",
            "Participants travel in from Barabanki, Sitapur, Rae Bareli, Ayodhya and Hardoi, and from Prayagraj, Varanasi and Gorakhpur further east.",
        ],
        "scene_title": "Lucknow on screen",
        "scene": "Uttar Pradesh's film policy has brought a wave of Hindi films and web series to Lucknow's lanes and monuments; Gulabo Sitabo was shot here, and local casting for shoots happens often. Uttar Pradesh is also one of the states of the Alee Club State Pageant. A Teen India title, grooming and a stage portfolio give a Lucknow teenager a real start, instead of a WhatsApp group of unverified 'casting calls'.",
        "tips": "Lucknow's tehzeeb shows at auditions: polite, clear introductions go a long way with the jury. Practise a one-minute introduction in Hindi or English.",
        "faq": [
            ("Are web series auditions in Lucknow genuine?", "Some are and many are not. A genuine audition never charges you for a role. Alee Club is a pageant, not a casting agency, and only charges a published audition fee for the contest itself."),
            ("I live in Varanasi or Gorakhpur. Should I come to Lucknow?", "Yes, Lucknow is the nearest Alee Club centre for eastern UP. You can also apply online in the app."),
        ],
    },
    {
        "slug": "kanpur", "name": "Kanpur", "state": "Uttar Pradesh", "zone": "north", "tier": "Tier 2", "lat": 26.4499, "lng": 80.3319,
        "lang": "Hindi and English",
        "nearby": ["Unnao", "Fatehpur", "Etawah", "Kannauj", "Farrukhabad", "Mainpuri", "Auraiya", "Jhansi", "Orai", "Banda"],
        "keywords": ["audition in Kanpur", "modelling audition in Kanpur", "acting audition in Kanpur"],
        "intro": [
            "Kanpur is one of Uttar Pradesh's biggest cities, with a huge student population and very few genuine stages for young talent. Alee Club's Kanpur audition fills that gap.",
            "It serves teens from Unnao, Fatehpur, Etawah, Kannauj and down to Jhansi and Banda in Bundelkhand, who would otherwise have to travel to Delhi or Lucknow.",
        ],
        "scene_title": "Talent from an industrial city",
        "scene": "Kanpur is known for leather, textiles and its colleges rather than film sets, which is exactly why a structured contest matters here: it gives a Kanpur teenager grooming, stage experience and a national platform without moving to Mumbai first.",
        "tips": "If your school timings clash with the audition, tell our team on WhatsApp. Teen auditions are planned around school schedules wherever possible.",
        "faq": [
            ("Kanpur or Lucknow, which audition should I choose?", "Choose the date that suits you. Both feed into the same national contest."),
            ("Is there an audition for kids in Kanpur?", "Little Stars kids applications are open through the Alee Club app for every city, including Kanpur."),
        ],
    },
    {
        "slug": "chandigarh", "name": "Chandigarh", "state": "Chandigarh, Punjab and Haryana", "zone": "north", "tier": "Tier 2", "lat": 30.7333, "lng": 76.7794,
        "lang": "Punjabi, Hindi and English",
        "nearby": ["Mohali", "Panchkula", "Zirakpur", "Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda", "Ambala", "Kurukshetra", "Yamunanagar", "Shimla", "Dehradun", "Jammu"],
        "keywords": ["audition in Chandigarh", "modelling audition in Chandigarh", "Punjabi song audition", "acting audition in Chandigarh"],
        "intro": [
            "Chandigarh, with Mohali and Panchkula, is the Alee Club centre for Punjab, Haryana, Himachal Pradesh and Jammu.",
            "Teens travel in from Ludhiana, Amritsar, Jalandhar, Patiala, Ambala, Shimla and Dehradun for Miss & Mr Teen India, and both Chandigarh and Punjab hold the Alee Club State Pageant.",
        ],
        "scene_title": "Punjabi music videos, films and fashion",
        "scene": "The Chandigarh tricity is the production base of the Punjabi music video and film industry, which needs new faces all the time. Grooming in ramp, expressions and camera confidence is exactly what a Punjabi song shoot or a brand campaign asks of a fresher.",
        "tips": "Punjabi is welcome at the audition. A short introduction plus one talent, even a few lines of a song, helps you stand out.",
        "faq": [
            ("I live in Ludhiana or Amritsar. Where do I audition?", "Chandigarh is the nearest Alee Club centre for all of Punjab."),
            ("Is there a Punjab State Pageant?", "Yes. Punjab and Chandigarh both hold the Alee Club State Pageant for ages 19 to 28, with no height bar."),
        ],
    },
    {
        "slug": "jaipur", "name": "Jaipur", "state": "Rajasthan", "zone": "west", "tier": "Tier 1", "lat": 26.9124, "lng": 75.7873,
        "lang": "Hindi, Rajasthani and English",
        "nearby": ["Ajmer", "Alwar", "Sikar", "Tonk", "Kota", "Bhilwara", "Jodhpur", "Udaipur", "Bikaner", "Bharatpur", "Jhunjhunu"],
        "keywords": ["audition in Jaipur", "acting audition in Jaipur", "modeling audition in Jaipur", "film audition in Jaipur", "dance audition in Jaipur"],
        "intro": [
            "Jaipur is the Alee Club audition centre for Rajasthan, and Rajasthan is one of the states where Alee Club runs its State Pageant.",
            "Participants come from Ajmer, Alwar, Sikar and Kota, and from Jodhpur, Udaipur and Bikaner further away.",
        ],
        "scene_title": "A city film crews love",
        "scene": "Jaipur's palaces and forts appear in films, music videos, wedding shoots and fashion campaigns all year round. Production teams often cast locally for these shoots, and a groomed, camera-ready teenager with a stage title has a real advantage.",
        "tips": "Many Jaipur participants are strong in folk dance. If you have a talent like Ghoomar or Kalbelia, mention it in your registration.",
        "faq": [
            ("Is there a Rajasthan State Pageant?", "Yes. Rajasthan is one of the states of the Alee Club State Pageant for ages 19 to 28, with no height bar."),
            ("I live in Udaipur or Jodhpur. Is Jaipur my nearest centre?", "Yes, or you can apply online through the Alee Club app."),
        ],
    },
    {
        "slug": "ahmedabad", "name": "Ahmedabad", "state": "Gujarat", "zone": "west", "tier": "Tier 1", "lat": 23.0225, "lng": 72.5714,
        "lang": "Gujarati, Hindi and English",
        "nearby": ["Gandhinagar", "Vadodara", "Anand", "Nadiad", "Mehsana", "Rajkot", "Bhavnagar", "Jamnagar", "Surat", "Bharuch"],
        "keywords": ["audition in Ahmedabad", "modelling audition in Ahmedabad", "acting audition in Ahmedabad", "Gujarati film audition"],
        "intro": [
            "Ahmedabad is the Alee Club centre for Gujarat, and Gujarat is one of the states of the Alee Club State Pageant.",
            "Teens audition here from Gandhinagar, Vadodara, Rajkot and Surat, and from Bhavnagar and Jamnagar in Saurashtra.",
        ],
        "scene_title": "Gujarati cinema and a city of entrepreneurs",
        "scene": "Gujarati cinema has grown quickly in recent years, and Gujarat's textile, jewellery and retail brands shoot a lot of local advertising. Gujarati teens are known for confidence on stage, often from years of garba during Navratri, and grooming turns that into ramp and camera skill.",
        "tips": "Bring the energy you bring to Navratri. A confident, smiling introduction in Gujarati, Hindi or English is perfect.",
        "faq": [
            ("I live in Surat. Should I choose Ahmedabad or Mumbai?", "Either works. Pick whichever date and travel suits you best."),
            ("Is there a Gujarat State Pageant?", "Yes. Gujarat is one of the states of the Alee Club State Pageant for ages 19 to 28."),
        ],
    },
    {
        "slug": "pune", "name": "Pune", "state": "Maharashtra", "zone": "west", "tier": "Tier 1", "lat": 18.5204, "lng": 73.8567,
        "lang": "Marathi, Hindi and English",
        "nearby": ["Pimpri-Chinchwad", "Lonavala", "Baramati", "Satara", "Sangli", "Kolhapur", "Solapur", "Ahilyanagar", "Chhatrapati Sambhajinagar", "Goa"],
        "keywords": ["audition in Pune", "modelling audition in Pune", "acting audition in Pune", "Marathi serial audition"],
        "intro": [
            "Pune is a student city with a deep culture of theatre, which makes it one of Alee Club's most lively audition centres in the West.",
            "Participants come from Pimpri-Chinchwad, Satara, Kolhapur, Solapur and Chhatrapati Sambhajinagar, and from Goa.",
        ],
        "scene_title": "FTII, Marathi theatre and Pune's young talent",
        "scene": "Pune is home to the Film and Television Institute of India and to a strong Marathi theatre and college drama tradition. Many Pune teens already act in school and college plays; a pageant adds ramp, grooming and camera confidence to that stage experience.",
        "tips": "If you have done college or school theatre, mention it. A short monologue can be your talent round.",
        "faq": [
            ("Pune or Mumbai, which should I pick?", "Both feed into the same national contest. Pick the date and travel that suit you."),
            ("I live in Goa. Is there an audition near me?", "Pune is the nearest Alee Club centre for Goa, and you can also apply online."),
        ],
    },
    {
        "slug": "indore", "name": "Indore", "state": "Madhya Pradesh", "zone": "north", "tier": "Tier 2", "lat": 22.7196, "lng": 75.8577,
        "lang": "Hindi and English",
        "nearby": ["Bhopal", "Ujjain", "Dewas", "Mhow", "Ratlam", "Khandwa", "Khargone", "Dhar", "Sagar"],
        "keywords": ["audition in Indore", "modelling audition in Indore", "acting audition in Indore", "audition in Bhopal"],
        "intro": [
            "Indore, Madhya Pradesh's biggest city, is the Alee Club centre for MP, and Madhya Pradesh is one of the states of the Alee Club State Pageant.",
            "Teens audition here from Bhopal, Ujjain, Dewas, Ratlam and the Nimar region.",
        ],
        "scene_title": "Madhya Pradesh, a rising shooting state",
        "scene": "Madhya Pradesh has become a favourite state for film and web series shoots, from Bhopal's lakes to the ghats of Maheshwar and the ruins of Mandu, and productions often hire local talent. Indore's college crowd, fashion retail and events scene make it a natural centre for young models.",
        "tips": "Bhopal participants can choose Indore or apply online. The jury looks for confidence, not a big-city accent.",
        "faq": [
            ("Is there an audition in Bhopal?", "Bhopal participants audition in Indore, the nearest centre, or apply online through the app."),
            ("Is there an MP State Pageant?", "Yes. Madhya Pradesh is one of the states of the Alee Club State Pageant for ages 19 to 28."),
        ],
    },
    {
        "slug": "nagpur", "name": "Nagpur", "state": "Maharashtra", "zone": "west", "tier": "Tier 2", "lat": 21.1458, "lng": 79.0882,
        "lang": "Marathi, Hindi and English",
        "nearby": ["Wardha", "Amravati", "Akola", "Yavatmal", "Chandrapur", "Bhandara", "Gondia", "Jabalpur", "Raipur", "Bhilai"],
        "keywords": ["audition in Nagpur", "modelling audition in Nagpur", "acting audition in Nagpur", "audition in Raipur"],
        "intro": [
            "Nagpur sits at the centre of India, which makes it the Alee Club centre for Vidarbha, Chhattisgarh and eastern Madhya Pradesh.",
            "Participants travel from Amravati, Chandrapur and Wardha, and from Raipur, Bhilai and Jabalpur.",
        ],
        "scene_title": "Giving central India a stage",
        "scene": "Young people in Vidarbha and Chhattisgarh rarely get a national pageant in their own region. The Nagpur audition brings the same contest, jury standards and grooming as the metros to central India, so talent does not have to move to Mumbai to be seen.",
        "tips": "Smaller audition groups in Nagpur mean more time with the jury. Use it: prepare a clear introduction and one talent.",
        "faq": [
            ("I live in Raipur. Is there an audition in Chhattisgarh?", "Chhattisgarh participants audition in Nagpur, the nearest centre, or apply online."),
            ("Is the Nagpur audition part of the national contest?", "Yes, it feeds into the same Miss & Mr Teen India grand finale in Delhi."),
        ],
    },
    {
        "slug": "patna", "name": "Patna", "state": "Bihar", "zone": "east", "tier": "Tier 2", "lat": 25.5941, "lng": 85.1376,
        "lang": "Hindi, Bhojpuri, Maithili and Magahi",
        "nearby": ["Hajipur", "Arrah", "Buxar", "Chhapra", "Gaya", "Muzaffarpur", "Darbhanga", "Begusarai", "Bhagalpur", "Purnia"],
        "keywords": ["audition in Patna", "Bhojpuri audition in Patna", "modeling audition in Patna", "acting audition in Patna", "web series audition in Patna"],
        "intro": [
            "Patna is the Alee Club centre for Bihar, and Bihar is one of the states of the Alee Club State Pageant.",
            "Teens audition here from Gaya, Muzaffarpur, Darbhanga, Bhagalpur, Arrah and Chhapra.",
        ],
        "scene_title": "Bhojpuri cinema, music and Bihar's young talent",
        "scene": "The Bhojpuri film and music industry is one of the biggest regional entertainment industries in India, and it constantly needs new faces for films, songs and videos. Many Bhojpuri 'audition' ads online are not genuine; a structured contest with a published fee and real grooming is a safer start.",
        "tips": "You can introduce yourself in Hindi, Bhojpuri, Maithili or Magahi. Confidence is what the jury scores.",
        "faq": [
            ("Is the Bhojpuri audition in Patna genuine?", "Alee Club does not cast for Bhojpuri films. We run a pageant with a published fee and real grooming that helps you start safely. Never pay anyone who promises a film role."),
            ("Is there a Bihar State Pageant?", "Yes. Bihar is one of the states of the Alee Club State Pageant for ages 19 to 28."),
        ],
    },
    {
        "slug": "ranchi", "name": "Ranchi", "state": "Jharkhand", "zone": "east", "tier": "Tier 2", "lat": 23.3441, "lng": 85.3096,
        "lang": "Hindi, Nagpuri and English",
        "nearby": ["Jamshedpur", "Dhanbad", "Bokaro", "Hazaribagh", "Ramgarh", "Deoghar", "Giridih", "Gumla"],
        "keywords": ["audition in Ranchi", "modelling audition in Ranchi", "acting audition in Jamshedpur"],
        "intro": [
            "Ranchi is the Alee Club centre for Jharkhand, a state whose young talent usually has to travel to Kolkata or Delhi for a national stage.",
            "Participants come from Jamshedpur, Dhanbad, Bokaro, Hazaribagh and Deoghar.",
        ],
        "scene_title": "Jharkhand's young talent",
        "scene": "Jharkhand has a growing regional film and music scene in Nagpuri and Hindi, and its hills and waterfalls draw shoots. What has been missing is a nearby, trusted contest with grooming. The Ranchi audition brings that to the state.",
        "tips": "If you live in Jamshedpur or Dhanbad, check the Ranchi date first; Kolkata is the alternative.",
        "faq": [
            ("I live in Jamshedpur. Where should I audition?", "Ranchi is the nearest Alee Club centre. Kolkata is the alternative, or you can apply online."),
            ("Is the Ranchi audition open to boys?", "Yes. Miss and Mr Teen India are open to girls and boys aged 13 to 19."),
        ],
    },
    {
        "slug": "bhubaneswar", "name": "Bhubaneswar", "state": "Odisha", "zone": "east", "tier": "Tier 2", "lat": 20.2961, "lng": 85.8245,
        "lang": "Odia, Hindi and English",
        "nearby": ["Cuttack", "Puri", "Khordha", "Berhampur", "Balasore", "Sambalpur", "Rourkela", "Angul"],
        "keywords": ["audition in Bhubaneswar", "Odia film audition", "modelling audition in Bhubaneswar"],
        "intro": [
            "Bhubaneswar is the Alee Club centre for Odisha, and Odia talent has a proud place on the Alee Club Wall of Fame.",
            "Participants come from Cuttack, Puri, Berhampur, Sambalpur and Rourkela.",
        ],
        "scene_title": "Ollywood and Odia talent on the national stage",
        "scene": "Swapna Priyadarshini, Miss Teen India 2017, finished in the top three of MTV Supermodel of the Year and made her Odia film debut in 2 Chocolate. Odisha's film industry, known as Ollywood, and its music video scene keep looking for fresh, groomed faces.",
        "tips": "Odia is welcome at the audition. If you trained in Odissi or another dance, it makes a strong talent round.",
        "faq": [
            ("Can I audition in Odia?", "Yes. Introduce yourself in Odia, Hindi or English, whichever you are most confident in."),
            ("I live in Rourkela. Is Bhubaneswar my centre?", "Yes, or apply online through the Alee Club app. Ranchi is an alternative."),
        ],
    },
]

GUIDES = [
    {
        "slug": "how-to-prepare-for-an-audition",
        "lang": "en",
        "title": "How to Prepare for Your First Audition: A Guide for Teens and Parents | Alee Club",
        "desc": "First audition? What to wear, what to bring, how to introduce yourself, and how to handle nerves. Practical tips from 28 seasons of Miss & Mr Teen India auditions.",
        "h1": "How to prepare for your first audition",
        "lead": "Twenty-eight seasons of auditions have taught us what makes a first-timer shine. None of it needs money or experience.",
        "sections": [
            ("One week before", ["Practise a one-minute introduction: your name, age, city, school or college, one thing you love and why you are here.", "Choose one talent you can show in 60 seconds, such as a dance, a song, a poem, a monologue or mimicry.", "Take two simple phone photos in daylight: a close-up and a full-length. No filters.", "Sleep well and drink water; it shows on camera."]),
            ("What to wear", ["Simple, well-fitting clothes in a solid colour. Avoid big logos and busy prints.", "Girls: light make-up, hair off the face. Boys: neat hair, clean shave or trimmed beard.", "Comfortable heels or flat shoes you can actually walk in. Practise walking in them."]),
            ("What to bring", ["Your registration confirmation from the Alee Club app or WhatsApp.", "A photo ID (school ID is fine) and, if under 18, a parent or guardian.", "Your printed photos, water, a snack and a small kit: comb, wipes, safety pins."]),
            ("In the room", ["Walk in, stand still, smile, look at the jury, then start. Pauses are fine.", "Speak slower than you think you need to. Clear beats fast.", "If you forget a line, smile and carry on. The jury is watching how you recover.", "Say thank you when you finish."]),
            ("After the audition", ["Results are shared on the registered phone number and in the Alee Club app.", "If you are shortlisted, you are invited to grooming. If not, ask for feedback and try again next season. Many title holders auditioned more than once."]),
        ],
    },
    {
        "slug": "how-to-spot-fake-auditions",
        "lang": "en",
        "title": "How to Spot Fake Auditions and Casting Scams in India | Alee Club",
        "desc": "Fake audition and casting scams target teens and parents every day. Learn the warning signs, what genuine auditions look like, and how to check before you pay.",
        "h1": "How to spot fake auditions and casting scams",
        "lead": "Every day, teenagers and parents in India lose money and trust to fake 'casting calls' on WhatsApp, Instagram and Telegram. These are the warning signs we teach every participant.",
        "sections": [
            ("Red flags", ["You are 'selected' for a role before anyone has seen you act.", "Someone asks you to pay for a role, a 'registration card', a 'producer fee' or a portfolio before an audition.", "You are asked to send private photos or videos, or to come alone to a hotel room or private flat.", "The only contact is a WhatsApp number, with no company name, address or website.", "Pressure: 'Pay today or lose the role.'"]),
            ("What genuine looks like", ["A named organisation with a real history you can check.", "A published fee for a contest or workshop, paid through a proper payment gateway with a receipt, never 'for the role'.", "Auditions in public venues, with parents welcome for minors.", "No promises of fame. Training, a stage and an honest chance."]),
            ("How Alee Club works", ["Alee Club is a pageant and grooming organisation, not a casting agency. We never sell roles.", "Our audition fee is published on each event in the Alee Club app and paid through a secure gateway.", "Parents or guardians stay with participants under 18 at every step.", "You can always call or WhatsApp us on +91 98111 26746 to check if a message really came from us."]),
            ("If you were cheated", ["Report it on the national cybercrime portal (cybercrime.gov.in) or call 1930.", "Keep screenshots of chats and payment receipts.", "Warn friends in the same groups so nobody else pays."]),
        ],
    },
    {
        "slug": "audition-kaise-dein",
        "lang": "hi",
        "title": "ऑडिशन कैसे दें? पहली बार ऑडिशन देने वालों के लिए पूरी गाइड | Alee Club",
        "desc": "ऑडिशन क्या होता है और ऑडिशन कैसे देते हैं? क्या पहनें, क्या बोलें, क्या ले जाएं और फेक ऑडिशन से कैसे बचें। Miss & Mr Teen India के 28 सीज़न का अनुभव।",
        "h1": "ऑडिशन कैसे दें: पहली बार के लिए पूरी गाइड",
        "lead": "ऑडिशन का मतलब है जूरी के सामने अपना टैलेंट और पर्सनैलिटी दिखाना। अनुभव या पैसा नहीं, तैयारी और आत्मविश्वास चाहिए। ये टिप्स 1997 से चल रहे Alee Club ऑडिशन के अनुभव से हैं।",
        "sections": [
            ("ऑडिशन क्या होता है?", ["ऑडिशन एक छोटा टेस्ट है जिसमें जूरी देखती है कि आप कैमरे या स्टेज पर कैसे दिखते हैं, कैसे बोलते हैं और कितने आत्मविश्वासी हैं।", "Alee Club के ऑडिशन में परिचय (introduction), रैंप वॉक और एक छोटा टैलेंट राउंड होता है।"]),
            ("एक हफ्ता पहले", ["एक मिनट का परिचय तैयार करें: नाम, उम्र, शहर, स्कूल/कॉलेज, आपकी पसंद और आप यहाँ क्यों हैं।", "60 सेकंड का एक टैलेंट चुनें: डांस, गाना, कविता, डायलॉग या मिमिक्री।", "दिन की रोशनी में दो साधारण फोटो लें: एक क्लोज़-अप और एक फुल-लेंथ। कोई फ़िल्टर नहीं।"]),
            ("क्या पहनें", ["सादे, फिट कपड़े, एक रंग के। बड़े लोगो या भारी प्रिंट से बचें।", "हल्का मेकअप, बाल चेहरे से हटे हुए। लड़के साफ़-सुथरे बाल और दाढ़ी।", "ऐसे जूते जिनमें आप आराम से चल सकें।"]),
            ("क्या साथ ले जाएं", ["Alee Club ऐप या WhatsApp पर मिला रजिस्ट्रेशन कन्फर्मेशन।", "फोटो ID (स्कूल ID चलेगा)। 18 साल से कम हैं तो माता-पिता या अभिभावक साथ हों।", "पानी, कुछ खाने को, कंघी और वाइप्स।"]),
            ("फेक ऑडिशन से कैसे बचें", ["जो बिना देखे 'रोल के लिए सिलेक्ट' कर दे, या रोल के बदले पैसे मांगे, वो फेक है।", "कोई प्राइवेट फोटो मांगे या होटल के कमरे में अकेले बुलाए तो तुरंत मना करें।", "धोखा हो तो cybercrime.gov.in पर शिकायत करें या 1930 पर कॉल करें।", "Alee Club कास्टिंग एजेंसी नहीं है और कभी रोल नहीं बेचता। फीस ऐप में साफ़ लिखी होती है।"]),
        ],
    },
]
