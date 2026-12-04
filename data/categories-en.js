// English Curated Category Bank for PALUNG.IO International Mode
// Rarity Tiers:
// 10 - 34  : PLANKTON (Common)
// 35 - 64  : KARANG (Uncommon)
// 65 - 88  : ABISAL (Rare)
// 89 - 100 : LEGENDA PALUNG (Ultra Rare)

const CATEGORIES_EN = [
  {
    id: "en-asian-countries",
    lang: "en",
    title: "Name a Country in Asia",
    theme: "geografi",
    hint: "There are 48+ recognized countries across East, Southeast, South, Central, and West Asia!",
    educationalNote: "Asia is Earth's largest and most populous continent, home to over 60% of the world's population.",
    answers: [
      { name: "Japan", aliases: ["nippon"], score: 14, fact: "An island nation of over 6,800 islands with one of the highest life expectancies in the world." },
      { name: "China", aliases: ["prc"], score: 14, fact: "Spans five geographical time zones yet officially uses a single national time zone (Beijing Time)." },
      { name: "India", aliases: ["bharat"], score: 16, fact: "The world's most populous country and the birthplace of chess (Chaturanga)." },
      { name: "Indonesia", aliases: ["ri"], score: 18, fact: "The world's largest archipelago nation with more than 17,000 islands." },
      { name: "Thailand", aliases: ["siam"], score: 22, fact: "The only Southeast Asian nation never colonized by a European power." },
      { name: "South Korea", aliases: ["korea"], score: 24, fact: "Known for having one of the fastest average internet speeds on Earth." },
      { name: "Vietnam", aliases: [], score: 28, fact: "Home to Son Doong, the largest known cave passage in the world by volume." },
      { name: "Kazakhstan", aliases: [], score: 48, fact: "The world's largest landlocked country by land area." },
      { name: "Nepal", aliases: [], score: 45, fact: "The only country with a non-rectangular national flag." },
      { name: "Oman", aliases: [], score: 66, fact: "One of the oldest continuously independent states in the Arab world." },
      { name: "Bhutan", aliases: [], score: 74, fact: "Measures national progress using Gross National Happiness instead of GDP alone." },
      { name: "Kyrgyzstan", aliases: [], score: 82, fact: "Over 90% of its territory sits more than 1,500 meters above sea level." },
      { name: "Timor-Leste", aliases: ["east timor"], score: 91, fact: "The first new sovereign state of the 21st century, gaining independence in 2002." }
    ]
  },
  {
    id: "en-chemical-elements",
    lang: "en",
    title: "Name an Element on the Periodic Table",
    theme: "sains",
    hint: "From everyday gases like Oxygen to rare heavy metals!",
    educationalNote: "There are 118 confirmed chemical elements, 94 of which occur naturally on Earth.",
    answers: [
      { name: "Oxygen", aliases: ["o"], score: 12, fact: "Makes up about 21% of Earth's atmosphere and nearly half of Earth's crust by mass." },
      { name: "Hydrogen", aliases: ["h"], score: 15, fact: "The lightest and most abundant chemical element in the universe." },
      { name: "Gold", aliases: ["au"], score: 18, fact: "So malleable that a single gram can be beaten into a 1-square-meter sheet." },
      { name: "Iron", aliases: ["fe"], score: 20, fact: "Forms most of Earth's inner and outer core." },
      { name: "Carbon", aliases: ["c"], score: 25, fact: "Forms both soft graphite and ultra-hard diamond depending on crystal structure." },
      { name: "Neon", aliases: ["ne"], score: 42, fact: "A noble gas that glows bright reddish-orange in high-voltage discharge tubes." },
      { name: "Mercury", aliases: ["hg"], score: 46, fact: "The only metallic element that is liquid at standard room temperature." },
      { name: "Titanium", aliases: ["ti"], score: 54, fact: "As strong as steel yet roughly 45% lighter." },
      { name: "Tungsten", aliases: ["w", "wolfram"], score: 72, fact: "Has the highest melting point of all pure metals at 3,422 °C." },
      { name: "Osmium", aliases: ["os"], score: 86, fact: "The densest naturally occurring element on Earth." },
      { name: "Francium", aliases: ["fr"], score: 93, fact: "An alkali metal so unstable that less than 30 grams exist in Earth's crust at any time." },
      { name: "Astatine", aliases: ["at"], score: 96, fact: "The rarest naturally occurring element in Earth's crust." }
    ]
  },
  {
    id: "en-programming-languages",
    lang: "en",
    title: "Name a Programming Language",
    theme: "umum",
    hint: "Used to build websites, apps, games, and AI systems!",
    educationalNote: "Modern software relies on hundreds of specialized programming languages.",
    answers: [
      { name: "Python", aliases: ["py"], score: 12, fact: "Named after the British comedy group Monty Python, not the snake." },
      { name: "JavaScript", aliases: ["js"], score: 14, fact: "Created in just 10 days by Brendan Eich in 1995." },
      { name: "Java", aliases: [], score: 18, fact: "Originally called Oak before being renamed after Java coffee." },
      { name: "C++", aliases: ["cpp"], score: 24, fact: "Powers major game engines, browsers, and high-frequency trading systems." },
      { name: "Go", aliases: ["golang"], score: 44, fact: "Designed at Google for fast compilation and built-in concurrency." },
      { name: "Rust", aliases: [], score: 48, fact: "Guarantees memory safety without needing a garbage collector." },
      { name: "Kotlin", aliases: [], score: 52, fact: "Named after Kotlin Island near Saint Petersburg and is Google's preferred Android language." },
      { name: "Elixir", aliases: [], score: 74, fact: "Runs on the Erlang VM (BEAM) for massive fault-tolerant concurrency." },
      { name: "Haskell", aliases: [], score: 78, fact: "A purely functional language with lazy evaluation." },
      { name: "Erlang", aliases: [], score: 84, fact: "Originally built by Ericsson for telecom switches with 99.9999999% uptime." },
      { name: "Brainfuck", aliases: [], score: 92, fact: "An esoteric language with only 8 single-character commands." },
      { name: "Zig", aliases: [], score: 90, fact: "A modern systems language aiming to replace C with explicit memory control." }
    ]
  },
  {
    id: "en-solar-system",
    lang: "en",
    title: "Name a Planet or Dwarf Planet in Our Solar System",
    theme: "sains",
    hint: "Includes the 8 major planets plus recognized dwarf planets!",
    educationalNote: "Our Solar System orbits the Sun at roughly 828,000 km/h around the Milky Way.",
    answers: [
      { name: "Earth", aliases: ["terra"], score: 12, fact: "The only known world with liquid surface water and life." },
      { name: "Mars", aliases: [], score: 14, fact: "Home to Olympus Mons, the tallest volcano in the Solar System." },
      { name: "Jupiter", aliases: [], score: 16, fact: "More massive than all other planets in the Solar System combined." },
      { name: "Saturn", aliases: [], score: 18, fact: "Its average density is lower than liquid water." },
      { name: "Venus", aliases: [], score: 22, fact: "Spins backward compared to most planets and is the hottest planet." },
      { name: "Neptune", aliases: [], score: 36, fact: "Has supersonic winds exceeding 2,000 km/h." },
      { name: "Uranus", aliases: [], score: 38, fact: "Rotates almost completely on its side at a 98-degree axial tilt." },
      { name: "Pluto", aliases: [], score: 44, fact: "Has a heart-shaped nitrogen glacier larger than Texas." },
      { name: "Ceres", aliases: [], score: 74, fact: "The largest object in the asteroid belt between Mars and Jupiter." },
      { name: "Eris", aliases: [], score: 86, fact: "Its discovery in 2005 sparked the reclassification of Pluto." },
      { name: "Haumea", aliases: [], score: 92, fact: "An egg-shaped dwarf planet that spins once every 3.9 hours." },
      { name: "Makemake", aliases: [], score: 94, fact: "Named after the Rapa Nui creator deity of Easter Island." }
    ]
  },
  {
    id: "en-deep-sea-creatures",
    lang: "en",
    title: "Name a Deep-Sea Creature",
    theme: "sains",
    hint: "Animals living in the twilight, midnight, or abyssal ocean zones!",
    educationalNote: "Over 80% of the ocean remains unmapped and unexplored by humans.",
    answers: [
      { name: "Anglerfish", aliases: ["angler"], score: 18, fact: "Uses a bioluminescent lure on its forehead to attract prey in total darkness." },
      { name: "Giant Squid", aliases: ["squid"], score: 22, fact: "Has eyes the size of dinner plates to detect faint light in the deep." },
      { name: "Sperm Whale", aliases: [], score: 28, fact: "Dives deeper than 2,000 meters to hunt giant squid." },
      { name: "Goblin Shark", aliases: [], score: 52, fact: "A living fossil with a protruding jaw that snaps forward to catch prey." },
      { name: "Vampire Squid", aliases: [], score: 58, fact: "Eats falling marine snow rather than hunting live prey." },
      { name: "Coelacanth", aliases: [], score: 74, fact: "Thought extinct for 66 million years until rediscovered off South Africa in 1938." },
      { name: "Barreleye Fish", aliases: ["barreleye"], score: 86, fact: "Has a completely transparent head with upward-pointing tubular eyes." },
      { name: "Yeti Crab", aliases: [], score: 91, fact: "Grows bacteria on its hairy claws near hydrothermal vents." },
      { name: "Mariana Snailfish", aliases: ["snailfish"], score: 96, fact: "Recorded living at depths beyond 8,000 meters in the Mariana Trench." }
    ]
  },
  {
    id: "en-world-landmarks",
    lang: "en",
    title: "Name a Famous World Landmark or Monument",
    theme: "geografi",
    hint: "Iconic structures from any continent!",
    educationalNote: "UNESCO lists over 1,100 World Heritage Sites across the globe.",
    answers: [
      { name: "Eiffel Tower", aliases: ["eiffel"], score: 12, fact: "Grows up to 15 cm taller in summer due to thermal expansion of iron." },
      { name: "Great Wall of China", aliases: ["great wall"], score: 15, fact: "Stretches over 21,000 kilometers across northern China." },
      { name: "Taj Mahal", aliases: [], score: 18, fact: "Built from white marble that appears pinkish at dawn and golden by moonlight." },
      { name: "Colosseum", aliases: [], score: 24, fact: "Could hold up to 80,000 spectators in ancient Rome." },
      { name: "Machu Picchu", aliases: [], score: 38, fact: "Built by the Inca Empire in the 15th century high in the Andes." },
      { name: "Petra", aliases: [], score: 52, fact: "An ancient Nabataean city carved directly into rose-red sandstone cliffs." },
      { name: "Angkor Wat", aliases: [], score: 56, fact: "The largest religious monument in the world, located in Cambodia." },
      { name: "Borobudur", aliases: [], score: 68, fact: "The world's largest Buddhist temple, built in Central Java, Indonesia." },
      { name: "Nan Madol", aliases: [], score: 93, fact: "An ancient basalt-log city built atop coral reefs in Micronesia." }
    ]
  },
  {
    id: "en-musical-instruments",
    lang: "en",
    title: "Name a Musical Instrument",
    theme: "umum",
    hint: "Strings, percussion, wind, or traditional instruments worldwide!",
    educationalNote: "Archaeologists have found bone flutes over 40,000 years old.",
    answers: [
      { name: "Guitar", aliases: [], score: 12, fact: "One of the most widely played instruments globally." },
      { name: "Piano", aliases: [], score: 14, fact: "Its full name 'pianoforte' means 'soft-loud' in Italian." },
      { name: "Violin", aliases: [], score: 18, fact: "Contains over 70 individual wooden pieces." },
      { name: "Saxophone", aliases: ["sax"], score: 36, fact: "Invented by Adolphe Sax in Belgium in 1840." },
      { name: "Harp", aliases: [], score: 44, fact: "A concert pedal harp has 47 strings and 7 pedals." },
      { name: "Angklung", aliases: [], score: 72, fact: "A bamboo percussion instrument from West Java recognized by UNESCO." },
      { name: "Theremin", aliases: [], score: 86, fact: "Played without physical contact by moving hands near two antennas." },
      { name: "Hurdy-Gurdy", aliases: ["hurdy gurdy"], score: 92, fact: "Produces sound using a hand-cranked rosined wheel rubbing against strings." }
    ]
  },
  {
    id: "en-indonesian-wonders",
    lang: "en",
    title: "Name an Indonesian Island, Dish, or Cultural Icon",
    theme: "nusantara",
    hint: "Explore Indonesia's archipelago, cuisine, and heritage!",
    educationalNote: "Indonesia spans over 1,300 ethnic groups and 700+ living languages.",
    answers: [
      { name: "Bali", aliases: [], score: 12, fact: "Known as the Island of the Gods and famous for its terraced rice paddies." },
      { name: "Rendang", aliases: [], score: 18, fact: "A slow-cooked spiced beef dish from West Sumatra." },
      { name: "Komodo", aliases: ["komodo dragon"], score: 24, fact: "The largest living lizard species on Earth, native to eastern Indonesia." },
      { name: "Batik", aliases: [], score: 36, fact: "Traditional wax-resist fabric dyeing recognized by UNESCO." },
      { name: "Java", aliases: ["jawa"], score: 26, fact: "The world's most populous island, home to over 150 million people." },
      { name: "Wayang Kulit", aliases: ["wayang"], score: 58, fact: "Traditional shadow puppetry accompanied by a gamelan orchestra." },
      { name: "Raja Ampat", aliases: [], score: 66, fact: "Harbors one of the highest marine biodiversity levels on Earth." },
      { name: "Toraja", aliases: ["tana toraja"], score: 84, fact: "Famous for Tongkonan boat-shaped houses in South Sulawesi." },
      { name: "Nias", aliases: [], score: 90, fact: "Known for megalithic stone-jumping traditions off Sumatra's west coast." }
    ]
  },
  {
    id: "en-chemical-elements",
    title: "Name a chemical element on the periodic table!",
    theme: "science",
    hint: "From everyday gases and metals to rare laboratory elements.",
    answers: [
      { name: "Oxygen", aliases: ["o", "o2"], score: 12, fact: "Makes up about 21% of Earth's atmosphere and is essential for cellular respiration." },
      { name: "Hydrogen", aliases: ["h", "h2"], score: 14, fact: "The lightest and most abundant element in the universe, fueling stars like our Sun." },
      { name: "Carbon", aliases: ["c"], score: 18, fact: "The backbone of all known organic life because it can form four stable covalent bonds." },
      { name: "Iron", aliases: ["fe"], score: 20, fact: "Earth's core is mostly molten and solid iron, generating our planet's magnetic field." },
      { name: "Gold", aliases: ["au"], score: 22, fact: "So chemically inert that ancient gold coins recovered from shipwrecks still gleam." },
      { name: "Nitrogen", aliases: ["n", "n2"], score: 28, fact: "Accounts for roughly 78% of the air we breathe every day." },
      { name: "Helium", aliases: ["he"], score: 34, fact: "Discovered in the Sun's spectrum in 1868 before it was ever found on Earth." },
      { name: "Sodium", aliases: ["na"], score: 44, fact: "A soft metal that explodes on contact with water, yet forms table salt with chlorine." },
      { name: "Uranium", aliases: ["u"], score: 56, fact: "A heavy radioactive element used as the primary fuel in nuclear reactors." },
      { name: "Titanium", aliases: ["ti"], score: 62, fact: "Prized in aerospace for having the highest strength-to-density ratio of any metallic element." },
      { name: "Tungsten", aliases: ["wolfram", "w"], score: 78, fact: "Has the highest melting point of any pure metal at 3,422 degrees Celsius." },
      { name: "Gallium", aliases: ["ga"], score: 84, fact: "A metal that stays solid at room temperature but melts right in your hand." },
      { name: "Osmium", aliases: ["os"], score: 92, fact: "The densest naturally occurring element on Earth, more than twice as dense as lead." },
      { name: "Oganesson", aliases: ["og"], score: 97, fact: "Element 118, the heaviest confirmed element on the periodic table, lasting milliseconds." }
    ]
  },
  {
    id: "en-musical-instruments",
    title: "Name a musical instrument!",
    theme: "culture",
    hint: "Strings, percussion, wind, keys, or traditional instruments worldwide.",
    answers: [
      { name: "Piano", aliases: ["grand piano", "keyboard"], score: 10, fact: "Its full name, pianoforte, literally means 'soft-loud' in Italian." },
      { name: "Guitar", aliases: ["acoustic guitar", "electric guitar"], score: 12, fact: "Modern six-string guitars evolved from medieval European lutes and vihuelas." },
      { name: "Drums", aliases: ["drum", "drum kit", "snare drum"], score: 16, fact: "Drums are among the oldest musical instruments, dating back thousands of years." },
      { name: "Violin", aliases: ["fiddle"], score: 20, fact: "A standard violin is assembled from over 70 individual pieces of wood." },
      { name: "Flute", aliases: [], score: 26, fact: "Bone flutes over 40,000 years old are the oldest known musical instruments ever found." },
      { name: "Saxophone", aliases: ["sax"], score: 34, fact: "Invented in the 1840s by Belgian instrument maker Adolphe Sax." },
      { name: "Trumpet", aliases: [], score: 36, fact: "Early valveless trumpets were used for military signaling as far back as ancient Egypt." },
      { name: "Cello", aliases: ["violoncello"], score: 48, fact: "Its pitch range closely mirrors the human singing voice." },
      { name: "Harp", aliases: [], score: 54, fact: "A concert pedal harp has 47 strings and seven foot pedals to change pitch." },
      { name: "Accordion", aliases: [], score: 66, fact: "Produces sound by forcing air through free metal reeds using hand-pumped bellows." },
      { name: "Sitar", aliases: [], score: 74, fact: "A plucked stringed instrument from India famous for its resonant sympathetic strings." },
      { name: "Bagpipes", aliases: ["bagpipe"], score: 76, fact: "Uses an airtight bag to supply continuous air to the pipes even while the player breathes." },
      { name: "Theremin", aliases: [], score: 89, fact: "An electronic instrument played without any physical contact, just moving hands in the air." },
      { name: "Hurdy-gurdy", aliases: ["hurdy gurdy"], score: 95, fact: "A medieval stringed instrument played by turning a hand-cranked rosined wheel." }
    ]
  },
  {
    id: "en-fermented-foods",
    title: "Name a fermented food or drink!",
    theme: "food",
    hint: "Made with yeast, good bacteria, or beneficial molds.",
    answers: [
      { name: "Yogurt", aliases: ["yoghurt"], score: 12, fact: "Milk fermented with lactic acid bacteria, rich in live probiotics." },
      { name: "Cheese", aliases: [], score: 14, fact: "There are over 1,800 distinct varieties of cheese worldwide." },
      { name: "Kimchi", aliases: [], score: 24, fact: "A staple Korean side dish of fermented napa cabbage and radish seasoned with chili and garlic." },
      { name: "Sourdough", aliases: ["sourdough bread", "bread"], score: 30, fact: "Leavened with wild yeast and lactic acid bacteria instead of commercial baker's yeast." },
      { name: "Soy Sauce", aliases: ["shoyu", "tamari"], score: 34, fact: "Traditional soy sauce is brewed by fermenting soybeans and wheat for months." },
      { name: "Kombucha", aliases: [], score: 48, fact: "Sweetened tea fermented by a symbiotic culture of bacteria and yeast (SCOBY)." },
      { name: "Tempeh", aliases: ["tempe"], score: 56, fact: "An Indonesian fermented soybean cake bound together by beneficial Rhizopus mold." },
      { name: "Miso", aliases: ["miso paste"], score: 58, fact: "A traditional Japanese seasoning paste made by fermenting soybeans with koji." },
      { name: "Sauerkraut", aliases: [], score: 62, fact: "Finely shredded cabbage fermented by lactic acid bacteria, popular across Central Europe." },
      { name: "Kefir", aliases: [], score: 74, fact: "A tangy fermented milk drink originating from the Caucasus Mountains." },
      { name: "Natto", aliases: [], score: 80, fact: "Japanese fermented soybeans famous for their sticky texture and high vitamin K2." },
      { name: "Injera", aliases: [], score: 92, fact: "A spongy Ethiopian flatbread made from teff flour fermented for several days." }
    ]
  },
  {
    id: "en-capital-cities",
    title: "Name a national capital city!",
    theme: "geography",
    hint: "From famous capitals to lesser-known seats of government.",
    answers: [
      { name: "Tokyo", aliases: [], score: 10, fact: "The most populous metropolitan area in the world, home to over 37 million people." },
      { name: "London", aliases: [], score: 12, fact: "Founded by the Romans nearly 2,000 years ago under the name Londinium." },
      { name: "Paris", aliases: [], score: 12, fact: "Known as the City of Light and home to the world's most visited museum, the Louvre." },
      { name: "Washington, D.C.", aliases: ["washington dc", "washington"], score: 18, fact: "A purpose-built capital city that is not part of any U.S. state." },
      { name: "Jakarta", aliases: [], score: 24, fact: "Indonesia's bustling capital on the northwest coast of Java." },
      { name: "Ottawa", aliases: [], score: 42, fact: "Chosen as Canada's capital in 1857 by Queen Victoria, partly for its defensible location." },
      { name: "Canberra", aliases: [], score: 48, fact: "Built in 1913 as a compromise between rivals Sydney and Melbourne." },
      { name: "Reykjavik", aliases: [], score: 64, fact: "The world's northernmost capital of a sovereign state." },
      { name: "Kathmandu", aliases: [], score: 70, fact: "Located in a Himalayan valley at an elevation of about 1,400 meters." },
      { name: "Ulaanbaatar", aliases: [], score: 82, fact: "The coldest national capital city in the world by average annual temperature." },
      { name: "Thimphu", aliases: [], score: 90, fact: "Bhutan's capital famously operates without a single traffic light." },
      { name: "Vaduz", aliases: [], score: 94, fact: "The tiny capital of Liechtenstein, with a population of around 5,700 people." }
    ]
  },
  {
    id: "en-dwarf-planets",
    title: "Name a dwarf planet or Kuiper Belt object!",
    theme: "science",
    hint: "Small worlds orbiting in the asteroid belt or beyond Neptune.",
    answers: [
      { name: "Pluto", aliases: [], score: 12, fact: "Features a giant heart-shaped nitrogen glacier called Tombaugh Regio." },
      { name: "Ceres", aliases: [], score: 42, fact: "The only dwarf planet located inside the main asteroid belt between Mars and Jupiter." },
      { name: "Eris", aliases: [], score: 56, fact: "Its discovery in 2005 prompted astronomers to redefine what counts as a planet." },
      { name: "Haumea", aliases: [], score: 74, fact: "Spins so fast (under 4 hours) that it stretched into an egg-like oval." },
      { name: "Makemake", aliases: [], score: 78, fact: "Named after the creator deity in Rapa Nui (Easter Island) mythology." },
      { name: "Sedna", aliases: [], score: 88, fact: "Takes more than 11,000 Earth years to complete a single orbit around the Sun." },
      { name: "Quaoar", aliases: [], score: 92, fact: "Possesses a planetary ring orbiting far outside the traditional Roche limit." },
      { name: "Orcus", aliases: [], score: 90, fact: "Often nicknamed the 'anti-Pluto' because its orbit sits directly opposite Pluto's." },
      { name: "Gonggong", aliases: [], score: 95, fact: "A reddish Kuiper Belt dwarf planet orbited by a moon named Xiangliu." },
      { name: "Arrokoth", aliases: [], score: 96, fact: "The farthest world ever explored up close by a spacecraft (New Horizons in 2019)." }
    ]
  },
  {
    id: "en-famous-rivers",
    title: "Name a famous river in the world!",
    theme: "geography",
    hint: "Major or historic waterways across any continent.",
    answers: [
      { name: "Nile", aliases: ["nile river"], score: 12, fact: "Flows roughly 6,650 kilometers northward through eleven African countries." },
      { name: "Amazon", aliases: ["amazon river"], score: 14, fact: "Discharges about one-fifth of all river water entering Earth's oceans." },
      { name: "Mississippi", aliases: ["mississippi river"], score: 20, fact: "Drains 31 U.S. states and two Canadian provinces into the Gulf of Mexico." },
      { name: "Thames", aliases: ["river thames"], score: 26, fact: "Flows right through central London past Tower Bridge and Parliament." },
      { name: "Ganges", aliases: ["ganga"], score: 34, fact: "Flows from the Himalayas across northern India to the Bay of Bengal." },
      { name: "Yangtze", aliases: ["yangtze river"], score: 42, fact: "Asia's longest river and home to the Three Gorges Dam." },
      { name: "Danube", aliases: ["danube river"], score: 48, fact: "Passes through 10 European countries—more nations than any other river." },
      { name: "Mekong", aliases: ["mekong river"], score: 56, fact: "Runs through six Asian nations from the Tibetan Plateau to Vietnam." },
      { name: "Rhine", aliases: ["rhine river"], score: 58, fact: "Lined with dozens of medieval castles through Germany and Western Europe." },
      { name: "Zambezi", aliases: ["zambezi river"], score: 78, fact: "Home to Victoria Falls, known locally as Mosi-oa-Tunya ('The Smoke That Thunders')." },
      { name: "Orinoco", aliases: ["orinoco river"], score: 88, fact: "Naturally linked to the Amazon basin via the Casiquiare canal." },
      { name: "Yenisei", aliases: ["yenisei river"], score: 92, fact: "The largest river system flowing into the Arctic Ocean." }
    ]
  },
  {
    id: "en-dinosaurs",
    title: "Name a dinosaur or prehistoric creature!",
    theme: "science",
    hint: "Ancient reptiles of land, sea, or sky from the Mesozoic era.",
    answers: [
      { name: "T-Rex", aliases: ["tyrannosaurus rex", "tyrannosaurus", "trex"], score: 10, fact: "Had the strongest bite force of any known terrestrial animal." },
      { name: "Triceratops", aliases: [], score: 16, fact: "Sported three horns and a massive bony frill to defend against predators." },
      { name: "Velociraptor", aliases: ["raptor"], score: 20, fact: "In reality, it was about the size of a turkey and covered in feathers." },
      { name: "Stegosaurus", aliases: [], score: 24, fact: "Carried rows of bony back plates and four tail spikes called a thagomizer." },
      { name: "Brachiosaurus", aliases: ["brontosaurus"], score: 24, fact: "Its front legs were longer than its hind legs, giving it a giraffe-like posture." },
      { name: "Pterodactyl", aliases: ["pteranodon", "pterosaur"], score: 26, fact: "Flying reptiles with wingspans reaching over 7 meters." },
      { name: "Spinosaurus", aliases: [], score: 48, fact: "A semi-aquatic giant predator with a towering sail along its spine." },
      { name: "Ankylosaurus", aliases: [], score: 56, fact: "Armored like a living tank with a heavy bone club at the tip of its tail." },
      { name: "Mosasaurus", aliases: [], score: 62, fact: "A colossal marine lizard that ruled Late Cretaceous oceans." },
      { name: "Parasaurolophus", aliases: [], score: 74, fact: "Used its hollow head crest like a trombone to produce low-frequency calls." },
      { name: "Therizinosaurus", aliases: [], score: 88, fact: "Grew the longest claws of any known animal—nearly one meter long!" },
      { name: "Quetzalcoatlus", aliases: [], score: 93, fact: "Among the largest flying animals ever to live, as tall as a giraffe when standing." }
    ]
  },
  {
    id: "en-scientists",
    title: "Name a famous scientist or inventor!",
    theme: "science",
    hint: "Pioneers who transformed physics, biology, computing, or engineering.",
    answers: [
      { name: "Albert Einstein", aliases: ["einstein"], score: 10, fact: "Developed general relativity and the iconic equation E = mc²." },
      { name: "Isaac Newton", aliases: ["newton"], score: 12, fact: "Formulated the laws of motion and universal gravitation." },
      { name: "Nikola Tesla", aliases: ["tesla"], score: 18, fact: "Championed alternating current (AC) power distribution." },
      { name: "Thomas Edison", aliases: ["edison"], score: 16, fact: "Held over 1,000 U.S. patents including the phonograph." },
      { name: "Marie Curie", aliases: ["curie"], score: 26, fact: "The first person to win two Nobel Prizes in two different sciences." },
      { name: "Galileo Galilei", aliases: ["galileo"], score: 28, fact: "Observed Jupiter's four largest moons through a telescope in 1610." },
      { name: "Charles Darwin", aliases: ["darwin"], score: 24, fact: "Proposed evolution by natural selection after his voyage on HMS Beagle." },
      { name: "Alan Turing", aliases: ["turing"], score: 52, fact: "Laid the theoretical foundations of computer science and helped crack Enigma." },
      { name: "Ada Lovelace", aliases: ["lovelace"], score: 64, fact: "Wrote the first published algorithm intended for a computing machine." },
      { name: "Johannes Kepler", aliases: ["kepler"], score: 74, fact: "Discovered that planets follow elliptical rather than circular orbits." },
      { name: "Rosalind Franklin", aliases: ["franklin"], score: 80, fact: "Her X-ray diffraction Photo 51 was crucial to revealing DNA's double helix." },
      { name: "Al-Khwarizmi", aliases: ["khwarizmi"], score: 88, fact: "9th-century scholar whose name gave rise to the word 'algorithm'." }
    ]
  },
  {
    id: "en-olympic-sports",
    title: "Name an Olympic sport!",
    theme: "general",
    hint: "Official events from the Summer or Winter Olympic Games.",
    answers: [
      { name: "Swimming", aliases: [], score: 10, fact: "One of only four sports featured at every modern Summer Olympics since 1896." },
      { name: "Basketball", aliases: [], score: 12, fact: "Became an official Olympic medal sport in 1936." },
      { name: "Gymnastics", aliases: ["artistic gymnastics"], score: 16, fact: "Has been part of the modern Olympic program since the inaugural 1896 Games." },
      { name: "Athletics", aliases: ["track and field", "marathon", "sprint"], score: 18, fact: "Roots stretch directly back to the ancient Greek Olympic Games." },
      { name: "Badminton", aliases: [], score: 24, fact: "Shuttlecocks can exceed 400 km/h off a professional smash." },
      { name: "Archery", aliases: [], score: 34, fact: "Olympic archers shoot targets 70 meters away—roughly the length of 7 buses." },
      { name: "Fencing", aliases: [], score: 48, fact: "Uses electronic scoring circuits to detect blade touches within milliseconds." },
      { name: "Sport Climbing", aliases: ["climbing", "bouldering"], score: 54, fact: "Made its Olympic debut at Tokyo 2020." },
      { name: "Rowing", aliases: [], score: 56, fact: "Standard Olympic rowing races cover a straight 2,000-meter course." },
      { name: "Curling", aliases: [], score: 74, fact: "Sweepers polish the ice ahead of a 20 kg granite stone to control curl and speed." },
      { name: "Biathlon", aliases: [], score: 84, fact: "Combines cross-country skiing endurance with precision rifle marksmanship." },
      { name: "Modern Pentathlon", aliases: [], score: 92, fact: "Tests athletes across five distinct disciplines in one event." }
    ]
  },
  {
    id: "en-famous-mountains",
    title: "Name a famous mountain or volcano!",
    theme: "geography",
    hint: "Iconic peaks, active volcanoes, or mountain ranges worldwide.",
    answers: [
      { name: "Mount Everest", aliases: ["everest"], score: 10, fact: "Earth's highest peak above sea level at 8,848.86 meters." },
      { name: "Mount Fuji", aliases: ["fuji"], score: 14, fact: "Japan's iconic symmetrical stratovolcano and cultural symbol." },
      { name: "Mount Kilimanjaro", aliases: ["kilimanjaro"], score: 24, fact: "Africa's tallest peak and the highest free-standing mountain in the world." },
      { name: "Mount Vesuvius", aliases: ["vesuvius"], score: 32, fact: "Famous for its catastrophic 79 AD eruption that buried Pompeii." },
      { name: "Matterhorn", aliases: [], score: 46, fact: "A sharp pyramid-shaped Alpine peak straddling Switzerland and Italy." },
      { name: "Krakatoa", aliases: ["krakatau"], score: 52, fact: "Its 1883 eruption produced the loudest sound ever recorded in modern history." },
      { name: "Mount Bromo", aliases: ["bromo"], score: 58, fact: "An active volcano rising out of the Tengger Caldera in East Java, Indonesia." },
      { name: "K2", aliases: [], score: 64, fact: "The world's second-highest mountain, renowned among climbers as the 'Savage Mountain'." },
      { name: "Denali", aliases: ["mount mckinley"], score: 66, fact: "North America's highest peak, rising over 6,190 meters in Alaska." },
      { name: "Mount Etna", aliases: ["etna"], score: 70, fact: "Europe's tallest and one of the world's most continuously active volcanoes." },
      { name: "Aconcagua", aliases: [], score: 82, fact: "The highest mountain outside Asia, towering 6,961 meters in the Andes." },
      { name: "Mauna Kea", aliases: [], score: 86, fact: "Measured from its oceanic base, it is taller than Mount Everest at over 10,200 meters." }
    ]
  }
];

module.exports = { CATEGORIES_EN };
