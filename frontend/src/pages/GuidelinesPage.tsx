import { Link } from 'react-router-dom';

const lastUpdated = 'December 15, 2026';

const guidelines = [
  {
    category: 'Respect & Kindness',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
      </svg>
    ),
    rules: [
      'Treat every person with dignity and respect. No harassment, bullying, or intimidation.',
      'No hate speech, slurs, or discriminatory language based on race, gender, sexuality, religion, disability, or origin.',
      'No threats of violence, self-harm encouragement, or doxxing.',
      'Respect boundaries. If someone asks you to stop a topic, stop.',
    ],
  },
  {
    category: 'Legal & Ethical',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
    rules: [
      'You must be 18+. No exceptions. Suspected minors are immediately suspended.',
      'No illegal activities: drugs, weapons, fraud, copyright infringement, etc.',
      'No sexual content involving minors (CSAM) — immediate permanent ban + law enforcement report.',
      'No extreme violence, gore, or self-harm content.',
    ],
  },
  {
    category: 'Privacy & Safety',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
    rules: [
      'Never share personal info: full name, address, phone, email, social media, financial details.',
      'Never ask others for their personal information.',
      'Do not record, screenshot, photograph, or distribute video calls without explicit consent.',
      'Do not share links to external sites that request personal info (phishing).',
    ],
  },
  {
    category: 'Authenticity',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    rules: [
      'One account per person. No multiple accounts to evade blocks or bans.',
      'Use your real identity. No impersonation, catfishing, or fake profiles.',
      'Profile pictures must be of you (or appropriate avatars). No misleading images.',
      'Do not use VPNs/proxies to bypass country restrictions or bans.',
    ],
  },
  {
    category: 'Communication',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
    ),
    rules: [
      'Keep conversations appropriate. This is not an adult/sexual platform.',
      'No spam, repetitive messages, or bot-like behavior.',
      'No advertising, promotion, or solicitation of any kind.',
      'English is the default language. Use language filters for other languages.',
    ],
  },
  {
    category: 'Video Chat Specific',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
      </svg>
    ),
    rules: [
      'Camera on = face visible. No pointing camera at screens, photos, or inappropriate content.',
      'Dress appropriately. No nudity, partial nudity, or sexually suggestive clothing/poses.',
      'Background should be appropriate. No offensive posters, flags, or visible personal info.',
      'Use "Next" if uncomfortable. Do not pressure others to keep camera on.',
    ],
  },
];

const enforcement = [
  { level: 'Warning', description: 'First minor offense. Written notice via in-app notification.', color: 'yellow' },
  { level: 'Temporary Suspension', description: '24 hours to 30 days. Account inaccessible. Appeal available.', color: 'orange' },
  { level: 'Permanent Ban', description: 'Account permanently deleted. Device/IP may be blocked. No appeal for severe violations.', color: 'red' },
  { level: 'Law Enforcement', description: 'CSAM, credible threats, illegal acts. Immediate report to authorities (NCMEC, local police).', color: 'red' },
];

const reporting = [
  'Click the menu (⋮) during any chat → "Report User"',
  'Select reason: Harassment, Nudity, Spam, Fake Profile, Underage, Violence, Other',
  'Add details (optional but helpful)',
  'Submit — reviewed within 24 hours',
  'You\'ll receive a notification when action is taken',
];

export function GuidelinesPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-10">
      {/* Header */}
      <div className="text-center space-y-4">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">
          Community <span className="text-gradient">Guidelines</span>
        </h1>
        <p className="text-dark-100 text-lg">
          Last updated: {lastUpdated}
        </p>
        <p className="text-dark-100 max-w-2xl mx-auto">
          These guidelines keep Random Vibz safe, respectful, and fun for everyone.
          Violations may result in warnings, suspension, or permanent ban.
        </p>
      </div>

      {/* Golden Rule */}
      <div className="card-neon p-6 md:p-8 rounded-2xl text-center">
        <h2 className="font-display text-2xl font-bold mb-4">The Golden Rule</h2>
        <p className="text-dark-100 text-lg mb-2">
          <strong>Treat others how you want to be treated.</strong>
        </p>
        <p className="text-dark-100">
          Behind every screen is a real person with feelings. Be kind. Be respectful. Be human.
        </p>
      </div>

      {/* Guidelines Sections */}
      <section className="space-y-8">
        {guidelines.map((section, sectionIndex) => (
          <div key={section.category} className="card p-6 md:p-8">
            <div className="flex items-start gap-4 mb-6">
              <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center text-primary-400 flex-shrink-0">
                {section.icon}
              </div>
              <div>
                <h2 className="font-display text-xl font-bold">{section.category}</h2>
              </div>
            </div>
            <ul className="list-disc list-inside text-dark-100 space-y-3">
              {section.rules.map((rule, ruleIndex) => (
                <li key={`${sectionIndex}-${ruleIndex}`} className="leading-relaxed">{rule}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {/* Enforcement */}
      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">Enforcement & Consequences</h2>
        <p className="text-dark-100">We use a graduated response system based on severity:</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {enforcement.map((item) => (
            <div key={item.level} className={`card p-6 border-l-4 border-${item.color}-500`}>
              <h3 className="font-semibold text-lg mb-2 text-${item.color}-400">{item.level}</h3>
              <p className="text-dark-100 text-sm">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Reporting Process */}
      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">How to Report</h2>
        <div className="card p-6">
          <ol className="space-y-4">
            {reporting.map((step, index) => (
              <li key={index} className="flex gap-4">
                <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 font-medium flex-shrink-0">{index + 1}</span>
                <span className="text-dark-100 pt-1">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Specific Prohibitions */}
      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">Absolutely Prohibited (Zero Tolerance)</h2>
        <p className="text-dark-100">These result in immediate permanent ban:</p>
        <ul className="list-disc list-inside text-dark-100 space-y-2 ml-4">
          <li>Child sexual abuse material (CSAM) — reported to NCMEC/law enforcement</li>
          <li>Sexual content involving anyone under 18</li>
          <li>Credible threats of violence or self-harm</li>
          <li>Doxxing or sharing private personal information</li>
          <li>Hate speech targeting protected groups</li>
          <li>Impersonation for fraud or deception</li>
          <li>Automated abuse (bots, scripts, mass reporting)</li>
        </ul>
      </section>

      {/* Appeals */}
      <section className="card-neon p-6 rounded-2xl">
        <h2 className="font-display text-xl font-bold mb-3">Appeals Process</h2>
        <p className="text-dark-100 mb-4">If you believe a moderation action was incorrect:</p>
        <ol className="list-decimal list-inside text-dark-100 space-y-2 ml-4">
          <li>Email <a href="mailto:appeals@randomvibz.com" className="text-primary-400 hover:underline">appeals@randomvibz.com</a> within 30 days</li>
          <li>Include your username, action taken, and why you believe it was wrong</li>
          <li>Our safety team reviews within 7 business days</li>
          <li>Decisions are final. No further appeals for the same action.</li>
        </ol>
        <p className="text-dark-100 text-sm mt-4">
          <strong>Note:</strong> Permanent bans for CSAM, violence, or illegal acts are not appealable.
        </p>
      </section>

      {/* Links */}
      <div className="grid md:grid-cols-3 gap-4 text-center">
        <Link to="/safety" className="card p-4 hover:shadow-neon-purple transition-shadow">
          <svg className="w-8 h-8 mx-auto mb-2 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          <h3 className="font-semibold mb-1">Safety Center</h3>
          <p className="text-dark-100 text-sm">Tools & resources</p>
        </Link>
        <Link to="/terms" className="card p-4 hover:shadow-neon-purple transition-shadow">
          <svg className="w-8 h-8 mx-auto mb-2 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <h3 className="font-semibold mb-1">Terms of Service</h3>
          <p className="text-dark-100 text-sm">Legal agreement</p>
        </Link>
        <Link to="/privacy" className="card p-4 hover:shadow-neon-purple transition-shadow">
          <svg className="w-8 h-8 mx-auto mb-2 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <h3 className="font-semibold mb-1">Privacy Policy</h3>
          <p className="text-dark-100 text-sm">Data protection</p>
        </Link>
      </div>
    </div>
  );
}