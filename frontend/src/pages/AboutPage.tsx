
const team = [
  { name: 'Alex Chen', role: 'Founder & CEO', bio: 'Former Google engineer. Passionate about connecting people across borders.' },
  { name: 'Maria Santos', role: 'CTO', bio: 'Ex-Meta WebRTC team. Building real-time communication for 10+ years.' },
  { name: 'James Park', role: 'Head of Safety', bio: 'Trust & safety veteran. Previously at Discord and Bumble.' },
  { name: 'Priya Sharma', role: 'Head of Design', bio: 'Award-winning product designer. Focus on inclusive, accessible experiences.' },
];

const values = [
  { title: 'Privacy First', description: 'Your conversations are yours alone. End-to-end encryption, no recording, no data mining.' },
  { title: 'Safety Always', description: 'Real-time moderation, instant blocking, 18+ verification. Zero tolerance for abuse.' },
  { title: 'Global Community', description: 'Connecting people across 190+ countries. Language and culture should bring us together.' },
  { title: 'Radical Simplicity', description: 'No algorithms, no swiping, no games. Just two people talking. That\'s it.' },
];

const milestones = [
  { year: '2024', title: 'Concept & Research', description: 'Analyzed 50+ random chat platforms. Identified safety gaps and UX problems.' },
  { year: '2024', title: 'Core Development', description: 'Built WebRTC signaling, matching engine, and safety infrastructure.' },
  { year: '2025', title: 'Beta Launch', description: 'Private beta with 10,000 users. 99.9% uptime, zero safety incidents.' },
  { year: '2025', title: 'Public Launch', description: 'Global release. Mobile-optimized. Premium features in development.' },
];

export function AboutPage() {
  return (
    <div className="max-w-6xl mx-auto space-y-16">
      {/* Hero */}
      <section className="text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-500/10 border border-primary-500/20 text-primary-400 text-sm font-medium">
          <span className="w-2 h-2 bg-primary-400 rounded-full animate-pulse" />
          <span>About Random Vibz</span>
        </div>
        <h1 className="font-display text-5xl sm:text-6xl font-bold">
          Making the world feel
          <br />
          <span className="text-gradient">smaller, one chat at a time</span>
        </h1>
        <p className="text-dark-100 text-xl max-w-3xl mx-auto leading-relaxed">
          Random Vibz was born from a simple idea: the best connections happen when you least expect them.
          No algorithms deciding who you should meet. No profiles to curate. Just two humans, randomly connected,
          sharing a moment of genuine conversation.
        </p>
      </section>

      {/* Mission */}
      <section className="card-neon p-8 md:p-12 rounded-3xl">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold mb-6">Our Mission</h2>
            <p className="text-dark-100 text-lg mb-4 leading-relaxed">
              We believe the internet has become too curated, too algorithmic, too predictable.
              Social media shows you what you already like. Dating apps show you who you already match.
              But real life? Real life is random. It\'s the stranger on the train. The person in line at the coffee shop.
              The voice from another continent on a late-night call.
            </p>
            <p className="text-dark-100 text-lg mb-4 leading-relaxed">
              Random Vibz brings that serendipity online. A safe, moderated space where anyone can meet anyone,
              anywhere. Text or video. Anonymous but accountable. Global but personal.
            </p>
            <p className="text-dark-100 text-lg leading-relaxed">
              We\'re building the world\'s living room — one random connection at a time.
            </p>
          </div>
          <div className="relative">
            <div className="aspect-square bg-gradient-to-br from-primary-500/10 to-pink-500/10 rounded-3xl border border-primary-500/20 flex items-center justify-center">
              <svg className="w-1/2 h-1/2 text-primary-500/50" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <div className="absolute -bottom-6 -right-6 w-24 h-24 bg-gradient-to-br from-primary-500 to-pink-500 rounded-2xl opacity-20 blur-xl" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* Values */}
      <section>
        <div className="text-center mb-12">
          <h2 className="font-display text-3xl sm:text-4xl font-bold mb-4">Our Values</h2>
          <p className="text-dark-100 text-lg max-w-2xl mx-auto">Everything we build follows these principles</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {values.map((value, index) => (
            <div key={value.title} className="card-hover p-6 group" style={{ animationDelay: `${index * 100}ms` }}>
              <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center text-primary-400 mb-4 group-hover:scale-110 transition-transform duration-300">
                {index === 0 && <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>}
                {index === 1 && <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>}
                {index === 2 && <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" /></svg>}
                {index === 3 && <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>}
              </div>
              <h3 className="font-semibold text-lg mb-2">{value.title}</h3>
              <p className="text-dark-100 text-sm">{value.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Team */}
      <section>
        <div className="text-center mb-12">
          <h2 className="font-display text-3xl sm:text-4xl font-bold mb-4">The Team</h2>
          <p className="text-dark-100 text-lg max-w-2xl mx-auto">A small team with big ambitions</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {team.map((member, index) => (
            <div key={member.name} className="card-hover p-6 text-center group" style={{ animationDelay: `${index * 100}ms` }}>
              <div className="w-24 h-24 mx-auto mb-4 rounded-full bg-gradient-to-br from-primary-500 to-pink-500 flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                <span className="text-3xl font-bold text-white">{member.name.split(' ').map(n => n[0]).join('')}</span>
              </div>
              <h3 className="font-semibold text-lg mb-1">{member.name}</h3>
              <p className="text-primary-400 text-sm mb-3">{member.role}</p>
              <p className="text-dark-100 text-sm">{member.bio}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Milestones */}
      <section>
        <div className="text-center mb-12">
          <h2 className="font-display text-3xl sm:text-4xl font-bold mb-4">Our Journey</h2>
        </div>
        <div className="space-y-6">
          {milestones.map((milestone, index) => (
            <div key={milestone.year} className="card p-6 md:p-8 flex flex-col md:flex-row gap-6 relative">
              <div className="flex flex-col items-center md:items-start md:w-32">
                <span className="font-display text-3xl font-bold text-primary-400">{milestone.year}</span>
                {index < milestones.length - 1 && (
                  <div className="w-0.5 h-24 bg-gradient-to-b from-primary-500/30 to-transparent mt-2" />
                )}
              </div>
              <div className="flex-1 text-center md:text-left">
                <h3 className="font-semibold text-xl mb-2">{milestone.title}</h3>
                <p className="text-dark-100">{milestone.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Press / Contact */}
      <section className="card-neon p-8 md:p-12 rounded-3xl text-center">
        <h2 className="font-display text-3xl font-bold mb-4">Press & Partnerships</h2>
        <p className="text-dark-100 mb-8 max-w-2xl mx-auto">
          We\'re always open to collaborating with journalists, researchers, and organizations
          who share our vision for safer, more human online connections.
        </p>
        <a href="mailto:press@randomvibz.com" className="btn-primary inline-flex">
          Contact Press Team
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
          </svg>
        </a>
      </section>
    </div>
  );
}