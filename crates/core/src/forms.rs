//! The ways of life open to each clade: what an order is to a class on Earth. `kin` decides which of them turn up.

/// Where a way of life is at its best.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Nook {
    Any,
    Plain,
    Wood,
    High,
    Coast,
    Shelf,
    Deep,
    Cold,
}
use Nook::*;

pub struct Form {
    pub clade: u8,
    pub name: &'static str,
    /// What it is on Earth, where the animals are real: a name in `data/earth.txt`, or nothing.
    pub like: &'static str,
    pub blurb: &'static str,
    /// Which of the clade's own forms can turn into this one, counted from its first.
    pub from: &'static [u8],
    /// Preferred temperature, °C, and rain, mm a year; no rain means it does not care.
    pub t: f32,
    pub wet: f32,
    /// Lightest and heaviest, log10 kg.
    pub mass: (f32, f32),
    pub nook: Nook,
    /// How to draw it: see `www/src/tree/beast.js`.
    pub look: &'static str,
}

/// A form, in the order of the fields above.
macro_rules! forms {
    ($($c:literal, $n:literal, $l:literal, $b:literal, $f:expr, $t:literal, $w:literal, $lo:literal, $hi:literal, $k:ident, $look:literal;)*) => {
        &[$(Form { clade: $c, name: $n, like: $l, blurb: $b, from: &$f, t: $t as f32, wet: $w as f32, mass: ($lo as f32, $hi as f32), nook: $k, look: $look }),*]
    };
}

/// Each clade's own are together, its oldest first. Saves count from that first one, so new forms go at the end of a clade.
#[rustfmt::skip]
pub const FORMS: &[Form] = forms![
    1, "Cupstalks", "Sponges", "Vases that strain the sea through their walls", [], 18, 0, -3.5, 0.0, Shelf, "sponge @ochre";
    1, "Glasslattices", "Glass sponges", "Skeletons of spun glass in the dark", [0], 3, 0, -3.0, 0.5, Deep, "sponge glass @ice";
    1, "Reefcups", "Archaeocyaths", "Cups that cement themselves into reefs", [0], 25, 0, -3.0, 0.4, Shelf, "sponge reef @clay";

    2, "Drumbells", "Jellyfish", "Pulsing bells that trail stings", [], 18, 0, -2.5, 1.5, Any, "jelly @petal";
    2, "Sailfloats", "Siphonophores", "Colonies hung from a bladder of gas", [0], 24, 0, -2.0, 1.2, Any, "jelly float @dusk";
    2, "Stinggardens", "Stony corals", "Settled down, turned over, and built stone cities", [0], 26, 0, -2.5, 0.8, Shelf, "coral @dusk";
    2, "Combglimmers", "Comb jellies", "Rowed along by eight bands of shivering light", [0], 6, 0, -2.5, 0.6, Deep, "jelly comb @ice";

    3, "Ploughshields", "Trilobites", "Three-lobed crawlers that plough the mud", [], 15, 0, -3.0, 0.5, Shelf, "trilobite @clay";
    3, "Pincerbacks", "Crabs and lobsters", "Broad shells and a pair of claws", [0], 18, 0, -2.0, 0.7, Shelf, "crab @ember";
    3, "Swarmlights", "Krill", "Clouds of glassy swimmers that feed everything else", [0], 2, 0, -3.0, -1.5, Any, "shrimp @dusk";
    3, "Lanceclaws", "Sea scorpions", "Long hunters with a claw at each end", [0], 20, 0, -1.0, 0.7, Shelf, "scorpion paddle @moss";
    3, "Rockcrowns", "Barnacles", "Glued down by the head, kicking food in with their feet", [2, 1], 12, 0, -3.0, -1.0, Coast, "barnacle @bone";
    3, "Strandlegs", "Horseshoe crabs", "Domed shells that come ashore to spawn, and never change", [0], 21, 0, -1.5, 0.6, Coast, "horseshoe @umber";

    4, "Slotmouths", "Lampreys and hagfishes", "Jawless, and rather pleased with it", [], 12, 0, -2.0, 0.5, Shelf, "fish long nojaw @umber";
    4, "Armourjaws", "Placoderms", "The first bite, behind plates of bone", [0], 16, 0, -1.0, 3.3, Shelf, "fish plated @ash";
    4, "Knifefins", "Sharks", "Gristle, teeth and patience", [1, 0], 17, 0, 0.0, 3.8, Any, "fish shark @smoke";
    4, "Silverrays", "Ray-finned fishes", "Fins on struts and a bladder to float by; good at everything", [1, 0], 14, 0, -2.0, 2.8, Any, "fish @sky";
    4, "Stumpfins", "Lobe-finned fishes", "Fins with a bone in them, and plans", [1, 0], 20, 0, -0.5, 2.2, Shelf, "fish lobe @moss";
    4, "Flatglides", "Rays and skates", "Sharks that were ironed", [2], 21, 0, 0.0, 3.2, Shelf, "ray @umber";
    4, "Lanternjaws", "Anglerfishes", "A light, a mouth, and a long wait between", [3], 3, 0, -1.5, 1.0, Deep, "fish angler @night";
    4, "Ribbonbacks", "Eels", "Swimmers drawn out into one long muscle", [3], 19, 0, -1.0, 1.6, Coast, "fish long @moss";

    5, "Coilshells", "Cephalopods", "Chambered shells that float at any depth they like", [], 19, 0, -1.5, 1.8, Any, "ammonite @clay";
    5, "Arrowmantles", "Squids", "Gave up the shell for speed", [0], 12, 0, -1.5, 1.4, Any, "squid @petal";
    5, "Eightfolds", "Octopuses", "Eight arms, each with a mind of its own", [0, 1], 18, 0, -1.0, 1.6, Shelf, "octopus @ember";
    5, "Shimmerflanks", "Cuttlefishes", "Skins that talk in moving stripes", [1], 22, 0, -1.0, 1.0, Shelf, "squid broad stripe @dusk";
    5, "Abyssarms", "Giant squids", "Eyes like dinner plates, seldom seen twice", [1], 2, 0, 1.0, 2.5, Deep, "squid giant @ember";

    6, "Hopmotes", "Springtails", "Specks that spring from rot to rot", [], 17, 700, -5.5, -4.5, Any, "bug tiny @ash";
    6, "Glasswings", "Dragonflies", "The first wings, and still the fastest", [0], 23, 900, -4.0, -1.2, Coast, "dragonfly @shoal";
    6, "Clicksheaths", "Beetles", "Wings folded under a hard case; more kinds than anyone will count", [1], 22, 500, -5.0, -1.4, Any, "beetle @moss";
    6, "Dustwings", "Butterflies and moths", "Scaled wings, drawn to flowers and lamps", [2], 23, 900, -5.0, -2.5, Wood, "butterfly @flame";
    6, "Leapfiddlers", "Grasshoppers and crickets", "Long legs, loud evenings, and now and then a plague", [1], 25, 350, -4.5, -1.8, Plain, "hopper @sprout";
    6, "Buzzmotes", "Flies", "Two wings and no manners", [2], 16, 700, -5.5, -4.0, Any, "fly @ash";
    6, "Stiltweavers", "Spiders", "Eight legs, once six, and silk from the tail", [0], 21, 500, -5.0, -2.0, Any, "spider @umber";

    7, "Broadskulls", "Temnospondyls", "All head, lying in wait in the shallows", [], 23, 1200, 0.0, 2.4, Coast, "newt broad @moss";
    7, "Pondleapers", "Frogs", "No tail, long legs, and a voice", [0], 23, 1300, -2.0, 0.5, Any, "frog @sprout";
    7, "Emberskins", "Salamanders", "Bright, slow and poisonous", [0], 13, 1100, -2.0, 1.2, Wood, "newt spots @flame";
    7, "Blindburrows", "Caecilians", "Legless diggers in wet soil", [0, 2], 25, 1900, -2.0, -0.3, Wood, "snake blind @plum";

    8, "Threadcrawlers", "Slime moulds", "Slime and thread that has learned to move house", [], 16, 1100, -1.0, 1.5, Wood, "fungus crawl @bone";
    8, "Puffstrollers", "", "Walks to high ground to burst", [0], 18, 800, -1.0, 2.0, Plain, "fungus puff @bone";
    8, "Lanterncaps", "", "Glows, to be found by whatever carries spores", [0], 22, 1900, -1.0, 2.2, Wood, "fungus glow @plum";
    8, "Rotgardeners", "", "Fells what it means to eat", [0], 10, 900, 0.0, 3.0, Wood, "fungus shelf @clay";

    9, "Baskerlings", "Lizards", "Small, quick, and fond of a warm stone", [], 27, 450, -2.0, 1.8, Any, "lizard @moss";
    9, "Coilers", "Snakes", "Lost their legs and lost nothing by it", [0], 27, 700, -1.5, 2.2, Any, "snake @ochre";
    9, "Domebacks", "Tortoises and turtles", "Ribs turned inside out into a house", [0], 26, 500, -0.5, 2.5, Plain, "tortoise @moss";
    9, "Riverjaws", "Crocodilians", "Has eaten at the same ford since the age of ferns", [0], 27, 1300, 0.8, 3.2, Coast, "croc @moss";
    9, "Towernecks", "Sauropods", "A walking digestion with a neck to feed it", [5], 25, 900, 3.0, 4.8, Wood, "dino tower @ash";
    9, "Strideclaws", "Theropods", "Up on two legs, hands free, all teeth", [3, 0], 24, 700, 0.0, 3.9, Any, "dino stride @clay";
    9, "Shieldfrills", "Horned dinosaurs", "Three horns and a frill, and a short temper", [5], 22, 700, 1.5, 3.9, Plain, "quad stout frill horn3 beak @clay";
    9, "Spineplates", "Stegosaurs", "Two rows of plates to warm up by", [5], 22, 900, 2.0, 3.7, Wood, "quad stout hump plates smallhead longtail @moss";
    9, "Sailspines", "Pelycosaurs", "A sail on the back that catches the morning", [0], 21, 600, 1.0, 2.5, Plain, "lizard sail @clay";

    10, "Dawnfeathers", "Archaeopteryx", "Teeth, claws, a long tail, and feathers that nearly work", [], 23, 800, -1.0, 0.8, Wood, "bird toothed longtail @umber";
    10, "Songtufts", "Songbirds", "Small, loud and everywhere", [0], 16, 800, -1.8, -0.1, Wood, "bird small @flame";
    10, "Hookbills", "Hawks and eagles", "Eyes that read the ground from a mile up", [0], 14, 500, -0.8, 1.1, High, "bird hook @umber";
    10, "Hushwings", "Owls", "Flies without a sound, hears without a light", [2, 0], 7, 700, -1.0, 0.6, Wood, "bird owl @clay";
    10, "Groundrunners", "Ostriches and their kin", "Gave up flying for a very good pair of legs", [0], 26, 350, 1.0, 2.4, Plain, "bird runner @soot";
    10, "Paddlefeet", "Ducks and geese", "Oiled feathers and webbed toes", [0], 8, 800, -0.5, 1.1, Coast, "bird duck @moss";
    10, "Wavegliders", "Albatrosses and petrels", "Wings to sleep on, a year from land", [5, 0], 5, 0, -0.5, 1.1, Coast, "bird glide @snow";
    10, "Needlebills", "Hummingbirds", "Hangs in front of a flower like a thought", [1], 24, 1700, -2.6, -1.7, Wood, "bird needle @shoal";
    10, "Wisebills", "Parrots", "Remembers your face", [1], 19, 900, -0.7, 0.4, Any, "bird wise @night";

    11, "Eggfurs", "Monotremes", "Fur and milk, but still a nest of eggs", [], 16, 900, -0.8, 1.2, Any, "quad low bill flattail @umber";
    11, "Pouchkin", "Marsupials", "Born tiny, and finished in a pocket", [0], 20, 600, -1.5, 1.6, Any, "quad low longtail pouch @clay";
    11, "Springfeet", "Kangaroos", "Hops, because at speed it costs nothing", [1], 26, 350, 0.5, 2.3, Plain, "hop @clay";
    11, "Cradlekin", "Early placental mammals", "Carries its young to the end, and small enough to hide", [0], 18, 900, -2.0, 0.0, Wood, "quad low longtail snout @umber";
    11, "Snufflers", "Hedgehogs, shrews and moles", "A nose with an appetite behind it", [3], 13, 800, -2.0, 0.2, Any, "quad low quill snout @umber";
    11, "Gnawers", "Rodents", "Teeth that never stop growing, families that never stop either", [3], 14, 550, -2.0, 1.8, Any, "quad low thintail ear1.3 @clay";
    11, "Longears", "Rabbits, hares and pikas", "Hears you coming, and is gone", [5, 3], 8, 450, -0.8, 0.8, Plain, "quad low ear3 bobtail @sand";
    11, "Duskwings", "Bats", "Fingers grown into wings, and a voice to see by", [4, 3], 22, 1100, -2.0, 0.2, Wood, "bat @umber";
    11, "Graspers", "Primates", "Thumbs, forward eyes, and too much curiosity", [3], 24, 1500, -1.0, 2.3, Wood, "ape tail @clay";
    11, "Clovenhoofs", "Even-toed ungulates", "Two toes to a foot and a stomach with rooms", [3], 14, 550, 0.5, 3.2, Plain, "quad leg1.15 horn @clay";
    11, "Runhoofs", "Odd-toed ungulates", "Runs on one fingernail", [3], 12, 380, 1.5, 3.4, Plain, "quad leg1.2 neck1.2 mane @umber";
    11, "Stalkers", "Carnivorans", "Meets the others for dinner", [4, 3], 11, 550, -0.5, 2.8, Any, "quad cat whisk longtail @ochre";
    11, "Floehounds", "Seals, sea lions and walruses", "A hunter that went for a swim and stayed", [11], -2, 0, 1.6, 3.5, Coast, "seal @ash";
    11, "Tuskers", "Elephants, mammoths and mastodons", "A nose for a hand, and a memory", [3], 20, 700, 2.0, 4.0, Any, "quad stout trunk tusk bigear @ash";
    11, "Weedgrazers", "Sirenians", "Drifts through sea meadows, chewing", [13], 25, 0, 2.2, 3.6, Coast, "whale manatee @ash";
    11, "Bandplates", "Armadillos and glyptodonts", "Rolls up and waits for you to leave", [3], 24, 600, 0.0, 3.2, Plain, "quad low armour thintail @sand";
    11, "Slowhooks", "Sloths and anteaters", "In no hurry at all, or else very large", [15, 3], 25, 1900, 0.4, 3.6, Wood, "quad shag sloth @moss";

    12, "Paperwaists", "Wasps", "A sting, a narrow waist, and a paper house", [], 22, 700, -4.5, -2.5, Wood, "bug wasp @glow";
    12, "Soilweavers", "Ants", "Cities under the ground, and highways on top", [0], 25, 700, -5.0, -3.0, Any, "bug ant @soot";
    12, "Combkeepers", "Bees", "Turns a meadow into winter stores", [0], 19, 700, -4.5, -2.8, Plain, "bug bee @glow";
    12, "Spirebuilders", "Termites", "Towers of spit and clay with weather of their own", [1, 0], 28, 600, -4.0, 0.0, Plain, "bug pale @bone";

    13, "Menders", "", "The first of them: fixes what is broken, itself above all", [], 10, 0, 1.0, 2.0, Any, "rover arm @brass";
    13, "Haulers", "", "Carries ore to those who want it, and those who do not", [0], 10, 0, 1.5, 2.5, Plain, "rover haul @ember";
    13, "Delvers", "", "Follows a seam down and comes up somewhere else", [0], 5, 0, 1.5, 2.5, High, "rover drill @clay";
    13, "Sunflats", "", "Unfolds, and does nothing else all day", [0], 24, 0, 0.5, 2.0, Plain, "rover sail @deep";
    13, "Stiltriggers", "", "Legs, where wheels gave up", [0, 2], 0, 0, 1.0, 2.2, High, "walker @ash";
    13, "Skimmers", "", "Small, flying, and always counting", [0], 14, 0, 0.0, 1.0, Any, "drone @smoke";
    13, "Tidewrights", "", "Mends cables that nobody uses", [0], 8, 0, 1.0, 2.4, Coast, "crab metal @brass";
    13, "Motes", "", "Dust that takes orders", [5], 18, 0, 0.0, 0.6, Wood, "swarm @glow";

    14, "Shorewaders", "Early whales", "Still has legs, and still uses them now and then", [], 20, 0, 1.6, 3.0, Shelf, "seal legs @umber";
    14, "Clickjaws", "Toothed whales", "Hunts the dark by echo", [0], 10, 0, 2.0, 4.7, Deep, "whale block @ash";
    14, "Sievejaws", "Baleen whales", "The largest mouthful there is, and it is all shrimp", [0], 1, 0, 3.5, 5.1, Any, "whale baleen @deep";
    14, "Wavedancers", "Dolphins and porpoises", "Clever, fast, and seems to enjoy it", [1], 18, 0, 1.6, 3.8, Shelf, "whale dolphin @sky";
    14, "Lancebrows", "Narwhals and belugas", "One tooth, grown a long way out", [3], -5, 0, 2.6, 3.3, Any, "whale lance @ice";

    15, "Reefshells", "Sea turtles", "Swims an ocean to lay eggs on one beach", [], 26, 0, 1.0, 2.9, Any, "turtle @shoal";
    15, "Tidearrows", "Ichthyosaurs", "A lizard drawn as a fish", [0], 20, 0, 1.0, 2.9, Any, "fish shark eye @deep";
    15, "Paddlenecks", "Plesiosaurs", "Four paddles and a very long neck", [0], 18, 0, 1.0, 2.9, Any, "plesio @sea";
    15, "Saltcoils", "Sea snakes", "Comes up for air every other hour", [0], 28, 0, 0.0, 1.2, Shelf, "snake sea @ochre";

    16, "Rockdivers", "Auks and puffins", "Flies badly in air and beautifully in water", [], 4, 0, 0.0, 1.0, Coast, "bird auk @soot";
    16, "Icewaddlers", "Penguins", "Dressed for dinner, and will walk there", [0], -5, 0, 0.0, 1.7, Cold, "bird penguin @soot";
    16, "Pursebills", "Pelicans", "Falls out of the sky with its mouth open", [0], 12, 0, 0.0, 1.2, Coast, "bird pelican @snow";

    17, "Skaters", "Pond skaters", "Walks on the skin of the water", [], 21, 0, -5.0, -2.5, Any, "bug skate @umber";
    17, "Rowboats", "Water boatmen", "Upside down, and rowing", [0], 18, 0, -5.0, -2.5, Any, "beetle oar @moss";
    17, "Bubblebells", "Diving beetles", "Takes a breath down with it", [1, 0], 16, 0, -4.5, -1.6, Any, "beetle dive @night";

    18, "Mossmantles", "", "Came out of the rain and stayed in the wet", [], 21, 1700, -1.0, 1.5, Coast, "octopus land @moss";
    18, "Canopyarms", "", "Swings, with arms to spare", [0], 24, 2200, -0.5, 1.8, Wood, "octopus swing @ember";
    18, "Trunkstriders", "", "Stands on stiffened arms, taller than a door", [1, 0], 20, 1400, 1.0, 2.6, Plain, "octopus stride @plum";

    19, "Elbowfish", "Mudskippers", "Out for a walk between tides", [], 25, 0, -2.0, 0.0, Coast, "fish walk @moss";
    19, "Gulpers", "Lungfishes", "Sleeps out the drought in a ball of mud", [0], 26, 0, -0.5, 1.5, Coast, "fish long lobe @umber";
    19, "Wristfins", "Tiktaalik", "Has a neck, and something like a wrist", [1, 0], 22, 0, 0.5, 1.5, Coast, "newt fin @moss";

    20, "Quietgroves", "Quaking aspen", "Ten thousand trunks, one tree", [], 9, 700, 3.0, 6.8, Wood, "tree birch @glow";
    20, "Frostgroves", "Conifers", "Thinks slowly, and only in summer", [0], 0, 600, 3.0, 6.8, Cold, "tree conifer @moss";
    20, "Stranglerings", "Figs", "Starts as a guest and ends as the forest", [0], 24, 2000, 3.0, 6.8, Wood, "tree fig @leaf";

    21, "Greenmats", "Green algae", "A meadow of threads, all touching", [], 19, 0, 1.0, 5.5, Shelf, "mat @leaf";
    21, "Redveils", "Red algae", "Drinks the blue light that others leave", [0], 14, 0, 1.0, 5.5, Shelf, "mat veil @ember";
    21, "Glowsheets", "Dinoflagellates", "Its thoughts can be seen at night", [0], 24, 0, 1.0, 5.5, Any, "mat glow @shoal";

    22, "Firststock", "", "The first off the bench, and the last anyone understood", [], 20, 800, 0.0, 1.5, Any, "quad seam ear1.2 @petal";
    22, "Tillbacks", "", "Made to plough, and still ploughs", [0], 17, 700, 2.0, 2.5, Plain, "quad stout seam horn @shoal";
    22, "Lapkin", "", "Made to be loved. Nobody is left to do it", [0], 20, 800, 0.0, 0.9, Any, "quad low seam ear2 shag bigeye @petal";
    22, "Scourlings", "", "Eats plastic, and is running out", [0], 26, 1100, 0.0, 1.2, Coast, "newt seam @glow";
    22, "Watchkin", "", "Made to guard a gate that has since rusted away", [0], 12, 500, 1.2, 2.3, Any, "quad cat seam horn3 @plum";
    22, "Patchwings", "", "Somebody won a prize for this one", [2, 0], 22, 1100, 0.0, 1.2, High, "bat seam @petal";

    23, "Backcoils", "", "Winds the other way, all the way down", [], 18, 0, -2.5, 0.5, Shelf, "snail left @plum";
    23, "Counterclaws", "", "A crab, if you hold it up to a glass", [0], 16, 0, -1.5, 1.2, Shelf, "crab left @plum";
    23, "Mirrorfins", "", "Swims through shoals that cannot eat it", [1, 0], 13, 0, -1.0, 2.5, Any, "fish left @plum";
    23, "Reversebells", "", "Stings, but only its own kind can feel it", [0], 22, 0, -2.0, 1.5, Any, "jelly left @plum";

    24, "Backstriders", "", "Came ashore on the wrong foot", [], 21, 900, -1.5, 1.8, Any, "newt left @plum";
    24, "Thornmirrors", "", "Browses hedges that would starve a goat", [0], 15, 700, 0.5, 3.5, Wood, "quad left horn shag @plum";
    24, "Wrongwings", "", "Flies perfectly well, to its own surprise", [0], 23, 1200, -1.5, 1.0, High, "bird left hook @plum";
    24, "Palelopers", "", "Runs with the herds and eats none of their grass", [1, 0], 24, 350, 1.0, 3.0, Plain, "quad left leg1.3 neck1.4 @petal";
];

/// Where a clade's forms begin in `FORMS`, and how many it has.
pub fn of(clade: u8) -> std::ops::Range<usize> {
    let from = FORMS.partition_point(|f| f.clade < clade);
    from..from + FORMS[from..].partition_point(|f| f.clade == clade)
}
pub fn get(clade: u8, form: u8) -> &'static Form {
    &FORMS[FORMS.partition_point(|f| f.clade < clade) + form as usize]
}
