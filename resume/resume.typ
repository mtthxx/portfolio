// Auto-compiled from cv.toml via Typst (written in Rust)
// Run `npm run build:cv` to regenerate web/public/resume.pdf

#let data = json("cv-generated.json")

#set document(
  title: data.profile.name + " — Curriculum Vitae",
  author: data.profile.name,
)

#set page(
  paper: "us-letter",
  margin: (x: 0.48in, y: 0.38in),
  footer: context [
    #set text(size: 7pt, fill: rgb("#64748b"))
    #data.profile.name #h(1fr) #data.profile.role #h(1fr) Page #counter(page).display("1 / 1", both: true)
  ],
)

#set text(
  font: ("Helvetica Neue", "Inter", "Arial"),
  size: 8.1pt,
  fill: rgb("#0c1712"),
)

#set par(leading: 0.46em, spacing: 0.36em, justify: false)

#let accent = rgb("#047857")
#let muted = rgb("#475569")
#let rule_color = rgb("#cbd5e1")

#let section_heading(title) = {
  v(0.5em)
  text(size: 7.7pt, weight: "bold", tracking: 0.11em, fill: accent, upper(title))
  v(-0.46em)
  line(length: 100%, stroke: 0.55pt + rule_color)
  v(0.22em)
}

// Header
#grid(
  columns: (1fr, auto),
  align: (left + bottom, right + bottom),
  [
    #text(size: 18.5pt, weight: "bold", tracking: -0.02em, data.profile.name)
    #h(0.5em)
    #text(size: 9pt, weight: "medium", fill: muted, data.profile.role)
  ],
  [
    #set text(size: 7.8pt, fill: muted)
    #if data.profile.phone != "" [#data.profile.phone]#if data.profile.phone != "" and data.profile.email != "" [ · ]#if data.profile.email != "" [#link("mailto:" + data.profile.email)[#text(fill: accent, data.profile.email)]] \
    #link(data.profile.linkedin_url)[#text(fill: accent, "LinkedIn")] · #link(data.profile.github_url)[#text(fill: accent, "github.com/" + data.profile.github_username)] · #data.profile.location
  ]
)

// Professional Summary
#section_heading("Professional Summary")
#text(size: 8pt, fill: rgb("#1e293b"), data.profile.summary)

// Experience
#section_heading("Experience")
#for exp in data.experience [
  #block(breakable: false)[
    #grid(
      columns: (1fr, auto),
      [
        #text(weight: "bold", size: 8.5pt, exp.role)
        #text(fill: muted, " · ")
        #text(weight: "semibold", fill: rgb("#1e293b"), exp.org)
      ],
      [#text(size: 7.7pt, fill: muted, exp.period + " · " + exp.location)]
    )
    #v(0.08em)
    #for h in exp.highlights [
      #pad(left: 0.6em, top: 0.03em, bottom: 0.03em)[
        • #h
      ]
    ]
  ]
  #v(0.22em)
]

// Education
#section_heading("Education")
#for edu in data.education [
  #grid(
    columns: (1fr, auto),
    [
      #text(weight: "bold", size: 8.6pt, edu.institution)
      #text(fill: muted, " — ")
      #text(style: "italic", size: 8.1pt, edu.degree)
    ],
    [#text(size: 7.8pt, fill: muted, edu.period + " · ") #text(size: 7.8pt, weight: "semibold", fill: accent, "CGPA: 8.3 / 10")]
  )
  #v(0.08em)
  #text(size: 7.7pt, fill: muted, edu.honors)
]

// Technical Skills
#section_heading("Technical Skills")
#for grp in data.skills [
  #text(weight: "bold", size: 7.9pt, grp.group + ": ")
  #text(size: 7.9pt, fill: rgb("#1e293b"), grp.items.map(it => it.name).join(", ")) \
  #v(0.05em)
]

// Projects
#section_heading("Projects")
#for proj in data.projects [
  #block(breakable: false)[
    #grid(
      columns: (1fr, auto),
      column-gutter: 1em,
      [
        #text(weight: "bold", size: 8.4pt, proj.title)
        #text(fill: muted, " — " + proj.subtitle)
      ],
      [#text(size: 7.5pt, fill: accent, weight: "semibold", proj.metric)]
    )
    #v(0.06em)
    #for line in proj.architecture [
      #pad(left: 0.6em, top: 0.025em, bottom: 0.025em)[
        • #line
      ]
    ]
  ]
  #v(0.2em)
]

// Certifications & Areas of Interest
#grid(
  columns: (1.25fr, 0.75fr),
  column-gutter: 1.2em,
  [
    #section_heading("Certifications")
    #for aw in data.awards.slice(0, 3) [
      #pad(left: 0.35em, top: 0.03em, bottom: 0.03em)[
        • #text(weight: "semibold", aw.title) — #text(size: 7.6pt, fill: muted, aw.issuer)
      ]
    ]
  ],
  [
    #section_heading("Areas of Interest")
    #text(size: 7.8pt, fill: rgb("#1e293b"), data.profile.interests.join(" · "))
  ]
)
