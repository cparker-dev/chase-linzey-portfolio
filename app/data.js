// ─────────────────────────────────────────────────────────────
// All site content lives here. Edit this file to update text,
// jobs, projects, or images — no need to touch the layout code.
// ─────────────────────────────────────────────────────────────

export const SITE = {
  name: "Chase Linzey",
  role: "Landscape Designer",
  status: "Pursuing licensure in landscape architecture",
  location: "Orlando, Florida",
  availability: "Open to opportunities",
  heroLine: "Thoughtful places, built around people and the land they share.",
  heroImage: "/images/rio-rico-asla-1.jpg",

  // Rotating hero images. `focus` is the part of the board to keep in frame
  // ("x% y%"), and `zoom` crops in past the board's titles and labels.
  // Clicking the hero opens the full, uncropped board.
  heroSlides: [
    { src: "/images/rio-rico-asla-1.jpg", focus: "50% 82%", zoom: 1.16, caption: "Rio Rico Frontage Road — ASLA submission", alt: "Rendering of a shaded, tree-lined streetscape from the Rio Rico Frontage Road project" },
    { src: "/images/capstone-14.jpg", focus: "30% 48%", zoom: 1.25, caption: "Convivial Landscapes — natural habitat meander", alt: "Rendering of a desert habitat path with native trees and birds, from the Convivial Landscapes capstone" },
    { src: "/images/capstone-15.jpg", focus: "25% 60%", zoom: 1.3, caption: "Convivial Landscapes — shaded walking path", alt: "Rendering of a shaded, curving walking path with a person and dog, from the Convivial Landscapes capstone" },
    { src: "/images/capstone-16.jpg", focus: "0% 50%", zoom: 1.35, caption: "Convivial Landscapes — study model", alt: "Close-up photos of a physical site model with trees and planting" },
  ],


  // Images in the scrolling strip
  marquee: [
    "/images/capstone-3.jpg", "/images/rio-rico-asla-4.jpg", "/images/infinity-garden-1.jpg", "/images/capstone-8.jpg",
    "/images/sensory-garden-2.jpg", "/images/rio-rico-asla-7.jpg", "/images/rivera-1.jpg", "/images/capstone-14.jpg",
    "/images/arid-garden-1.jpg", "/images/rio-rico-2.jpg", "/images/coatimundi-1.jpg",
  ],
  headshot: "/images/headshot.jpg",

  about: {
    paragraphs: [
      "I'm a landscape designer based in Orlando, Florida, and I'm open to new opportunities. Most recently I worked at Innovations Design Group, an architecture and planning firm, on residential and commercial projects from early concept through design development: site plans, planting and material selections, drawings, and presentation graphics.",
      "I hold a Bachelor of Landscape Architecture from the University of Arizona and am working toward licensure as a landscape architect. My interest is in outdoor environments that balance people, place, and the natural systems around them — from native, water-wise planting to public spaces that bring communities together.",
      "Outside of design, I enjoy history, sports, and building computers.",
    ],
    quote:
      "We always talk about luck at the beginning of a life of creativity. I think it's important to be ready for that luck, and that is hard work. There are no shortcuts.",
    quoteAuthor: "Mikyoung Kim",
  },

  contact: {
    email: "chaselinzey@gmail.com",
    linkedin: "https://www.linkedin.com/in/chaseplinzey/",
    linkedinLabel: "linkedin.com/in/chaseplinzey",
  },

  experience: [
    {
      role: "Landscape Designer",
      org: "Innovations Design Group",
      meta: "Full-time · On-site · Orlando, Florida",
      period: "Jul 2026 — Dec 2026",
      bullets: [
        "Develop landscape design concepts, site plans, and visual presentations for residential and commercial projects",
        "Assist with planting plans, material selections, and overall outdoor space design",
        "Collaborate with architects, designers, and project teams to create functional and sustainable environments",
        "Prepare design drawings and graphics to communicate project ideas and solutions",
        "Apply principles of landscape architecture, creativity, and environmental design to enhance outdoor experiences",
        "Support projects from early concepts through design development",
      ],
    },
    {
      role: "Undergraduate Research Assistant II",
      org: "CAPLA, University of Arizona",
      meta: "Tucson, Arizona",
      period: "Feb 2026 — May 2026",
      bullets: [
        "Co-lead designer on a 6-person team developing a sustainable landscape proposal for the Rio Rico Frontage Road revitalization",
        "Conducted site analysis, terrain evaluation, and a planting strategy focused on native horticulture and ecosystem integration",
        "Produced design documentation in AutoCAD, Adobe Creative Suite, and SketchUp",
        "Contributed to the project's ASLA National Awards submission and early-phase construction planning",
      ],
    },
    {
      role: "Landscape Architecture Intern",
      org: "Kimley-Horn",
      meta: "Tucson, Arizona",
      period: "May 2025 — Aug 2025",
      bullets: [
        "Contributed to planning and design on 6+ projects across Greater Tucson totaling $10M+ in construction value",
        "Developed concept plans and technical drawings in AutoCAD, Civil 3D, and SketchUp",
        "Assisted with site analysis, park inventory, and roadway and irrigation design",
        "Took part in city meetings with clients and stakeholders",
      ],
    },
    {
      role: "Youth Conservation Intern",
      org: "National Park Service",
      meta: "American Southwest",
      period: "Jun 2021 — Aug 2021",
      bullets: [
        "Trail construction, maintenance, and habitat restoration across remote Southwest sites",
        "Fieldwork in native and invasive plant identification",
        "Supported conservation through ecological education and environmental stewardship",
      ],
    },
  ],

  education: {
    degree: "Bachelor of Landscape Architecture",
    school: "University of Arizona — College of Architecture, Planning & Landscape Architecture (CAPLA)",
    year: "May 2026",
    awards: [
      "Dean's Honor Roll — 6 semesters",
      "2026 CAPLA ASLA Merit Nomination",
      "Spring 2024 AZASLA Honor Award",
      "ASLA Member · CAPLA Ambassador",
    ],
  },

  skills: {
    software: ["AutoCAD", "Civil 3D", "SketchUp", "ArcGIS", "Adobe Photoshop", "Adobe Illustrator", "Adobe InDesign"],
    design: ["Planting Design", "Site Analysis", "Construction Documents", "Concept Design", "Graphic Design", "Hand Graphics", "Model Making", "GIS / Cartography"],
  },

  projects: [
    {
      id: "capstone",
      title: "Convivial Landscapes",
      subtitle: "Capstone · LAR 498 Studio",
      category: "Urban",
      tags: ["urban"],
      date: "Spring 2026",
      location: "Tucson, AZ",
      size: "6 acres",
      featured: true,
      images: Array.from({ length: 16 }, (_, i) => `/images/capstone-${i + 1}.jpg`),
      description: [
        "Empty, unused lots can become something meaningful for both people and the environment. This project is built on conviviality — a space where people, plants, and animals coexist in a way that feels natural and balanced.",
        "Rather than designing only for people or only for nature, the site is organized into zones that shift in use: plazas, playgrounds, and room for food trucks and local vendors on the human-focused end; protected habitat with limited access on the other; and transition zones where the two overlap.",
        "Basins and swales harvest and reuse water in the Sonoran Desert, and native mesquite, acacia, creosote, and saguaro were chosen for climate adaptation and ecosystem support. The result is a framework for turning leftover land across the Southwest into communal nodes that bring life back into the city.",
      ],
    },
    {
      id: "rio-rico-asla",
      title: "Rio Rico Frontage Road",
      subtitle: "ASLA National Awards Submission · Team Co-Lead",
      category: "Urban",
      tags: ["urban"],
      date: "Spring 2026",
      location: "Rio Rico, AZ",
      size: "3.8 miles",
      images: Array.from({ length: 12 }, (_, i) => `/images/rio-rico-asla-${i + 1}.jpg`),
      description: [
        "The ASLA National Awards package for the Rio Rico Frontage Road revitalization, covering the full 3.8-mile corridor from site analysis and concept development through construction documentation.",
        "The submission centers on heat mitigation, a native planting strategy with 112 trees, water-harvesting infrastructure, and buffered pedestrian paths designed for the Sonoran Desert.",
      ],
    },
    {
      id: "rio-rico-studio",
      title: "Rio Rico Corridor — Studio",
      subtitle: "Studio Project · Team Co-Lead",
      category: "Urban",
      tags: ["urban"],
      date: "Fall 2025 — Spring 2026",
      location: "Rio Rico, AZ",
      size: "3.8 miles",
      images: ["/images/rio-rico-1.jpg", "/images/rio-rico-2.jpg"],
      description: [
        "The original studio project, addressing intense reflective heat, missing shade, no buffer between pedestrians and the road, and flooding and erosion along 3.8 miles of frontage road.",
        "The design introduces 112 native trees — Desert Willow, Ironwood, Sweet Acacia, and Honey Mesquite — with water-harvesting basins and buffered walkways. This work became the foundation for the ASLA submission.",
      ],
    },
    {
      id: "infinity-garden",
      title: "Infinity Garden",
      subtitle: "Watermark Retirement Community · Group Project",
      category: "Garden",
      tags: ["garden"],
      date: "Fall 2025",
      location: "Tucson, AZ",
      size: "6,400 sq ft",
      images: ["/images/infinity-garden-1.jpg", "/images/infinity-garden-2.jpg"],
      description: [
        "A multi-zone courtyard garden for a retirement community with Garden, Recreation, Mystery, and Sensory zones, tied together by an infinity path linking community gardens, aroma gardens, and recreation space. Presented to Watermark Retirement's local board in December 2025.",
      ],
    },
    {
      id: "sensory-garden",
      title: "Mediterranean Sunken Sensory Garden",
      subtitle: "Solo Project",
      category: "Garden",
      tags: ["garden"],
      date: "Fall 2025",
      location: "Tucson, AZ",
      size: "0.4 acres",
      images: ["/images/sensory-garden-1.jpg", "/images/sensory-garden-2.jpg"],
      description: [
        "A Mediterranean-style garden exploring how abstract geometric art shapes outdoor space, influenced by Theorem of Forms and Mikyoung Kim's design principles. A lowered shade plaza is ringed by Cleveland sage and pomegranate, with elevated planters of layered texture creating enclosure and depth.",
      ],
    },
    {
      id: "arid-garden",
      title: "Arid Sonoran Garden",
      subtitle: "Solo Project",
      category: "Garden",
      tags: ["garden"],
      date: "Fall 2025",
      location: "Tucson, AZ",
      size: "600 sq ft",
      images: ["/images/arid-garden-1.jpg"],
      description: [
        "A drought-tolerant desert garden of Desert Willow, Honey Mesquite, Texas Sage, Ocotillo, Joshua Tree, Red Yucca, and Agave — every plant thriving on under 10 inches of rain a year. Canopies stay under 20 × 20 feet to create intimate focal points rather than imposing spaces.",
      ],
    },
    {
      id: "rivera",
      title: "Rivera Elementary Outdoor Campus",
      subtitle: "Solo Project",
      category: "Urban",
      tags: ["urban"],
      date: "Fall 2024",
      location: "Tucson, AZ",
      size: "2.3 acres",
      images: ["/images/rivera-1.jpg", "/images/rivera-2.jpg"],
      description: [
        "A campus revitalization addressing disjointed lawn space and a lack of connection to nature. Points of arrival with swings, four-square courts, shade and solar canopies, and a wooden arcade, plus natural play and garden spaces that work as outdoor classrooms throughout the day.",
      ],
    },
    {
      id: "coatimundi",
      title: "Coatimundi Habitat Suitability",
      subtitle: "GIS Analysis · Solo Project",
      category: "GIS",
      tags: ["gis"],
      date: "2025",
      location: "Pima County, AZ",
      size: "County-wide",
      images: ["/images/coatimundi-1.jpg"],
      description: [
        "An ArcGIS suitability model locating optimal coatimundi habitat in Southern Arizona, weighted 95% on vegetation type and 5% on distance from roads. It identified key habitat in the O'odham Reservation, Coronado National Forest, and the Rincon Mountain District.",
      ],
    },
  ],

  processPhotos: Array.from({ length: 8 }, (_, i) => `/images/process-${i + 1}.jpg`),
};

export const FILTERS = [
  { label: "All", value: "all" },
  { label: "Urban & Public", value: "urban" },
  { label: "Gardens", value: "garden" },
  { label: "GIS", value: "gis" },
];
