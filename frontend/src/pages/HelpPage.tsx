import { useState } from 'react';
import { Link } from 'react-router-dom';

interface FaqItem {
  question: string;
  answer: string;
}

const faqs: FaqItem[] = [
  {
    question: 'How do I start a chat?',
    answer: 'Click "Start Chat" on the dashboard or chat pages. Choose text or video, set your preferences (country, language), and you\'ll be matched with a random user.',
  },
  {
    question: 'Can I choose who I chat with?',
    answer: 'You can filter by country and language preferences. The matching is otherwise random. Premium features (coming soon) will offer more filtering options.',
  },
  {
    question: 'What happens when I click "Next"?',
    answer: 'You\'ll be immediately disconnected from the current chat and placed back in the queue to find a new match based on your preferences.',
  },
  {
    question: 'Is there a time limit on chats?',
    answer: 'No. You can chat as long as both parties want. Either person can end the chat at any time.',
  },
  {
    question: 'Do I need a camera for video chat?',
    answer: 'Yes, video chat requires a working camera and microphone. You can toggle them on/off during the call.',
  },
  {
    question: 'Why can\'t I access my camera/microphone?',
    answer: 'Check browser permissions (lock icon in address bar). Ensure no other app is using them. Try refreshing the page or restarting your browser.',
  },
  {
    question: 'How do I report someone?',
    answer: 'During a chat, click the menu (three dots) and select "Report User". Choose a reason and add details. Reports are reviewed within 24 hours.',
  },
  {
    question: 'What happens when I block someone?',
    answer: 'They can never match with you again. Any current chat ends immediately. They won\'t be notified.',
  },
  {
    question: 'Can I unblock someone?',
    answer: 'Yes, go to Settings > Privacy > Blocked Users and click "Unblock" next to their name.',
  },
  {
    question: 'Is Random Vibz free?',
    answer: 'Yes, all core features (text chat, video chat, matching, safety tools) are free. Premium subscriptions with extra features are planned for the future.',
  },
  {
    question: 'What are the age requirements?',
    answer: 'You must be 18 or older. Date of birth is verified at registration. Suspected underage users are suspended immediately.',
  },
  {
    question: 'How do I delete my account?',
    answer: 'Go to Settings > Danger Zone > Delete Account. This permanently removes all your data and cannot be undone.',
  },
  {
    question: 'Is my data encrypted?',
    answer: 'Yes. All data uses TLS 1.3 in transit and AES-256 at rest. Video calls use WebRTC with DTLS-SRTP encryption.',
  },
  {
    question: 'Does Random Vibz record calls?',
    answer: 'No. We never record, store, or have access to your video/audio streams. They are peer-to-peer encrypted.',
  },
  {
    question: 'What browsers are supported?',
    answer: 'Chrome 90+, Firefox 88+, Safari 14+, Edge 90+. Mobile browsers on iOS 14+ and Android 10+.',
  },
  {
    question: 'How do I contact support?',
    answer: 'Email support@randomvibz.com or use the contact form below. We typically respond within 24 hours.',
  },
];

const contactInfo = [
  { label: 'General Support', email: 'support@randomvibz.com', description: 'Account, technical, and general questions' },
  { label: 'Safety & Moderation', email: 'safety@randomvibz.com', description: 'Urgent safety concerns, appeals' },
  { label: 'Press & Partnerships', email: 'press@randomvibz.com', description: 'Media inquiries, business partnerships' },
  { label: 'Legal & Compliance', email: 'legal@randomvibz.com', description: 'GDPR, CCPA, legal requests' },
];

export function HelpPage() {
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredFaqs = faqs.filter(faq =>
    faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
    faq.answer.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-4xl mx-auto space-y-12">
      {/* Hero */}
      <div className="text-center space-y-4">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">
          Help & <span className="text-gradient">FAQ</span>
        </h1>
        <p className="text-dark-100 text-lg max-w-2xl mx-auto">
          Find answers to common questions. Can\'t find what you\'re looking for? Contact our support team.
        </p>
      </div>

      {/* Search */}
      <div className="card p-4 md:p-6">
        <label htmlFor="faq-search" className="sr-only">Search FAQ</label>
        <div className="relative max-w-xl mx-auto">
          <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-100" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            id="faq-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search help articles..."
            className="input pl-12 text-lg"
          />
        </div>
      </div>

      {/* FAQ List */}
      <section>
        <h2 className="font-display text-2xl font-bold mb-6">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {filteredFaqs.map((faq, index) => (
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

      {/* Contact Support */}
      <section>
        <h2 className="font-display text-2xl font-bold mb-6">Contact Support</h2>
        <div className="grid md:grid-cols-2 gap-6 mb-8">
          {contactInfo.map((item) => (
            <a
              key={item.label}
              href={`mailto:${item.email}`}
              className="card-hover p-6 group"
            >
              <h3 className="font-semibold text-lg mb-1 group-hover:text-primary-400 transition-colors">{item.label}</h3>
              <p className="text-primary-400 text-sm mb-2">{item.email}</p>
              <p className="text-dark-100 text-sm">{item.description}</p>
            </a>
          ))}
        </div>

        <div className="card-neon p-6 md:p-8 rounded-2xl">
          <h3 className="font-display text-xl font-bold mb-4">Still need help?</h3>
          <p className="text-dark-100 mb-6">
            Send us a message and we\'ll get back to you within 24 hours.
          </p>
          <form className="space-y-4 max-w-xl">
            <div>
              <label htmlFor="support-email" className="label">Your Email</label>
              <input id="support-email" type="email" className="input" placeholder="you@example.com" required />
            </div>
            <div>
              <label htmlFor="support-subject" className="label">Subject</label>
              <select id="support-subject" className="input">
                <option value="general">General Question</option>
                <option value="technical">Technical Issue</option>
                <option value="safety">Safety Concern</option>
                <option value="billing">Billing/Premium</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="support-message" className="label">Message</label>
              <textarea
                id="support-message"
                className="input min-h-[120px] resize-y"
                placeholder="Describe your issue..."
                required
              />
            </div>
            <button type="submit" className="btn-primary">Send Message</button>
          </form>
        </div>
      </section>

      {/* Quick Links */}
      <section>
        <h2 className="font-display text-2xl font-bold mb-6">Quick Links</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <Link to="/safety" className="card p-4 hover:shadow-neon-purple transition-shadow">
            <svg className="w-8 h-8 mx-auto mb-2 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <h3 className="font-semibold mb-1 text-center">Safety Center</h3>
            <p className="text-dark-100 text-sm text-center">Reporting, blocking, guidelines</p>
          </Link>
          <Link to="/privacy" className="card p-4 hover:shadow-neon-purple transition-shadow">
            <svg className="w-8 h-8 mx-auto mb-2 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            <h3 className="font-semibold mb-1 text-center">Privacy Policy</h3>
            <p className="text-dark-100 text-sm text-center">Data protection & rights</p>
          </Link>
          <Link to="/terms" className="card p-4 hover:shadow-neon-purple transition-shadow">
            <svg className="w-8 h-8 mx-auto mb-2 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <h3 className="font-semibold mb-1 text-center">Terms of Service</h3>
            <p className="text-dark-100 text-sm text-center">Legal terms & conditions</p>
          </Link>
        </div>
      </section>
    </div>
  );
}