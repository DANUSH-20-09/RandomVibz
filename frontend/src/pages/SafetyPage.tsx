import { useState } from 'react';

interface SafetyFeature {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: string;
  onClick?: () => void;
}

const safetyFeatures: SafetyFeature[] = [
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
      </svg>
    ),
    title: 'Report Users',
    description: 'Report inappropriate behavior, harassment, nudity, spam, or fake profiles. Our moderation team reviews all reports within 24 hours.',
    action: 'Report a User',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
      </svg>
    ),
    title: 'Block Users',
    description: 'Instantly block anyone who makes you uncomfortable. Blocked users can never match with you again.',
    action: 'View Blocked',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
      </svg>
    ),
    title: 'Skip / Next',
    description: 'Not vibing? Press "Next" to instantly disconnect and find a new match. No awkward goodbyes needed.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
    title: 'Age Verification',
    description: 'Strict 18+ enforcement. Date of birth required at registration. Suspected underage users are immediately suspended.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
    title: 'Encrypted Connections',
    description: 'All text chats and video calls use end-to-end encryption. Your conversations stay private.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    title: '24/7 Moderation',
    description: 'Our moderation team works around the clock. Automated systems detect and flag suspicious activity in real-time.',
  },
];

const guidelines = [
  { number: 1, title: 'Be Respectful', description: 'Treat everyone with kindness. No harassment, hate speech, or bullying.' },
  { number: 2, title: 'Stay Legal', description: 'No illegal activities, drugs, violence, or sexual content involving minors.' },
  { number: 3, title: 'Protect Privacy', description: 'Never share personal info (address, phone, financial details). Don\'t ask others for theirs.' },
  { number: 4, title: 'No Recording', description: 'Do not record, screenshot, or share video calls without explicit consent.' },
  { number: 5, title: 'Authentic Self', description: 'Use your real identity. No fake profiles, impersonation, or catfishing.' },
  { number: 6, title: 'Report Violations', description: 'See something wrong? Report it immediately. Help keep the community safe.' },
];

const faqs = [
  {
    question: 'How do I report someone?',
    answer: 'During a chat, click the three-dot menu and select "Report User". Choose a reason and add details. Our team reviews within 24 hours.',
  },
  {
    question: 'What happens when I block someone?',
    answer: 'They can never match with you again. Current chats end immediately. They won\'t be notified they were blocked.',
  },
  {
    question: 'Can I be banned?',
    answer: 'Yes. Serious violations (nudity, harassment, underage, illegal activity) result in permanent bans. Appeals can be submitted via email.',
  },
  {
    question: 'Is my video call recorded?',
    answer: 'No. Random Vibz never records video calls. WebRTC provides peer-to-peer encrypted streams that we cannot access.',
  },
  {
    question: 'How is my data protected?',
    answer: 'All data is encrypted in transit (TLS 1.3) and at rest (AES-256). We follow GDPR and CCPA. See our Privacy Policy for details.',
  },
  {
    question: 'What if someone is under 18?',
    answer: 'Report them immediately with reason "Underage". We suspend suspected minors instantly and require age verification to reinstate.',
  },
];

export function SafetyPage() {
  const [activeFaq, setActiveFaq] = useState<number | null>(null);

  return (
    <div className="max-w-4xl mx-auto space-y-12">
      {/* Hero */}
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 text-sm font-medium mb-4">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
          <span>Safety Center</span>
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-bold">
          Your Safety is Our
          <span className="text-gradient"> Top Priority</span>
        </h1>
        <p className="text-dark-100 text-lg max-w-2xl mx-auto">
          We\'ve built comprehensive safety tools to ensure every conversation on Random Vibz is respectful, secure, and enjoyable.
        </p>
      </div>

      {/* Safety Features */}
      <section>
        <h2 className="font-display text-2xl font-bold mb-6">Built-in Safety Tools</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {safetyFeatures.map((feature, index) => (
            <div key={feature.title} className="card-hover p-6 group" style={{ animationDelay: `${index * 50}ms` }}>
              <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center text-primary-400 mb-4 group-hover:scale-110 transition-transform duration-300">
                {feature.icon}
              </div>
              <h3 className="font-semibold text-lg mb-2">{feature.title}</h3>
              <p className="text-dark-100 mb-4">{feature.description}</p>
              {feature.action && (
                <button className="btn-ghost text-sm text-primary-400 hover:text-primary-300">{feature.action}</button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Community Guidelines */}
      <section>
        <h2 className="font-display text-2xl font-bold mb-6">Community Guidelines</h2>
        <div className="space-y-4">
          {guidelines.map((guideline) => (
            <div key={guideline.number} className="card p-4 flex gap-4">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-500 to-pink-500 flex items-center justify-center font-bold text-white flex-shrink-0">
                {guideline.number}
              </div>
              <div>
                <h3 className="font-semibold mb-1">{guideline.title}</h3>
                <p className="text-dark-100 text-sm">{guideline.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section>
        <h2 className="font-display text-2xl font-bold mb-6">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {faqs.map((faq, index) => (
            <div key={index} className="card overflow-hidden">
              <button
                onClick={() => setActiveFaq(activeFaq === index ? null : index)}
                className="w-full px-6 py-4 flex items-center justify-between text-left"
                aria-expanded={activeFaq === index}
              >
                <span className="font-medium">{faq.question}</span>
                <svg className={`w-5 h-5 text-dark-100 transition-transform ${activeFaq === index ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {activeFaq === index && (
                <div className="px-6 pb-6 border-t border-dark-300 animate-slide-down">
                  <p className="text-dark-100">{faq.answer}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Emergency Resources */}
      <section className="card-neon p-6 md:p-8 rounded-2xl">
        <h2 className="font-display text-xl font-bold mb-4 flex items-center gap-2">
          <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          Emergency Resources
        </h2>
        <p className="text-dark-100 mb-4">
          If you or someone else is in immediate danger, contact emergency services:
        </p>
        <div className="grid sm:grid-cols-3 gap-4">
          <a href="tel:911" className="btn-secondary text-center">🇺🇸 911 (US)</a>
          <a href="tel:112" className="btn-secondary text-center">🇪🇺 112 (EU)</a>
          <a href="tel:999" className="btn-secondary text-center">🇬🇧 999 (UK)</a>
        </div>
        <div className="mt-4 text-sm text-dark-200">
          <p>For non-emergency safety concerns, email <a href="mailto:safety@randomvibz.com" className="text-primary-400 hover:underline">safety@randomvibz.com</a></p>
        </div>
      </section>

      {/* Links */}
      <div className="grid md:grid-cols-3 gap-4 text-center">
        <Link to="/guidelines" className="card p-4 hover:shadow-neon-purple transition-shadow">
          <svg className="w-8 h-8 mx-auto mb-2 text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <h3 className="font-semibold mb-1">Community Guidelines</h3>
          <p className="text-dark-100 text-sm">Full rules and policies</p>
        </Link>
        <Link to="/privacy" className="card p-4 hover:shadow-neon-purple transition-shadow">
          <svg className="w-8 h-8 mx-auto mb-2 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <h3 className="font-semibold mb-1">Privacy Policy</h3>
          <p className="text-dark-100 text-sm">How we protect your data</p>
        </Link>
        <Link to="/terms" className="card p-4 hover:shadow-neon-purple transition-shadow">
          <svg className="w-8 h-8 mx-auto mb-2 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <h3 className="font-semibold mb-1">Terms of Service</h3>
          <p className="text-dark-100 text-sm">Legal terms and conditions</p>
        </Link>
      </div>
    </div>
  );
}

// Need to import Link
import { Link } from 'react-router-dom';