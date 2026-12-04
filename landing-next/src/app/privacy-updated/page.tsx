import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy - ByeBut',
  description: 'Privacy policy for ByeBut digital wellness platform',
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-zinc-950 py-12 px-4">
      <div className="max-w-4xl mx-auto bg-zinc-900 rounded-2xl shadow-lg p-8">
        <h1 className="text-3xl font-bold text-zinc-100 mb-6">Privacy Policy</h1>
        <p className="text-sm text-zinc-400 mb-8">Last updated: August 15, 2026</p>

        <div className="prose prose-lg max-w-none space-y-6">
          <section>
            <h2 className="text-xl font-semibold text-zinc-100">1. Information We Collect</h2>
            <p className="text-gray-700">ByeBut collects the following types of information:</p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>
                <strong>Device Usage Data:</strong> Screen time, app usage, and productivity metrics
              </li>
              <li>
                <strong>Account Information:</strong> Email, name, organization (if applicable)
              </li>
              <li>
                <strong>Wellness Data:</strong> Sleep patterns, digital wellness metrics, habit
                completion
              </li>
              <li>
                <strong>Aggregated Analytics:</strong> Anonymized, aggregated insights for
                benchmarking (with explicit consent)
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100">2. How We Use Your Data</h2>
            <p className="text-gray-700">We use your data for the following purposes:</p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>Provide and improve our digital wellness services</li>
              <li>Generate personalized insights and recommendations</li>
              <li>Create aggregated, anonymized benchmarks (with your explicit consent)</li>
              <li>Improve our algorithms and AI models</li>
              <li>Comply with legal obligations</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100">
              3. Data Sharing and Aggregated Insights
            </h2>
            <p className="text-gray-700">
              <strong>We NEVER sell individual user data.</strong> However, with your explicit
              consent, we may share:
            </p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>
                <strong>Anonymized, aggregated insights</strong> for industry benchmarking
              </li>
              <li>
                <strong>De-identified trends</strong> for research and reporting
              </li>
              <li>
                <strong>Statistical data</strong> that cannot be traced back to you or your
                organization
              </li>
            </ul>
            <p className="text-gray-700 mt-4">
              You can opt-out of data sharing at any time through your dashboard settings.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100">4. Data Storage and Security</h2>
            <p className="text-gray-700">
              <strong>Hybrid Architecture:</strong> We offer cloud-first mode for families and
              on-prem/local-first mode for institutions requiring data sovereignty.
            </p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>TLS encryption for all data in transit</li>
              <li>AES-256 encryption for data at rest</li>
              <li>Row-Level Security (RLS) for tenant isolation</li>
              <li>On-prem option available for institutions (contact sales)</li>
              <li>Cloud option with enterprise-grade security (families/business)</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100">5. Your Rights</h2>
            <p className="text-gray-700">You have the following rights regarding your data:</p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>
                <strong>Right to Access:</strong> Request a copy of your data
              </li>
              <li>
                <strong>Right to Delete:</strong> Request deletion of all your data
              </li>
              <li>
                <strong>Right to Portability:</strong> Export your data in a machine-readable format
              </li>
              <li>
                <strong>Right to Opt-Out:</strong> Revoke consent for data sharing at any time
              </li>
              <li>
                <strong>Right to Rectification:</strong> Request correction of inaccurate data
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100">6. Children's Privacy (COPPA)</h2>
            <p className="text-gray-700">
              <strong>
                We DO NOT collect data from children under 13 without parental consent.
              </strong>
            </p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>Parents must provide explicit consent for children's accounts</li>
              <li>We collect minimal data necessary for the service</li>
              <li>We do not share children's data with third parties</li>
              <li>Parents can delete their child's data at any time</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100">7. GDPR Compliance</h2>
            <p className="text-gray-700">For users in the European Union, we comply with GDPR:</p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>Lawful basis for processing: Consent and Legitimate Interest</li>
              <li>Data Protection Officer contact: privacy@byebut.com</li>
              <li>Data transfer outside EU: Only with adequate safeguards</li>
              <li>Data retention: Data is retained only as long as necessary</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100">8. Contact Us</h2>
            <p className="text-gray-700">For privacy-related questions, contact us at:</p>
            <ul className="list-none pl-6 text-gray-700 space-y-2">
              <li>
                <strong>Email:</strong> privacy@byebut.com
              </li>
              <li>
                <strong>Address:</strong> [Your Address]
              </li>
              <li>
                <strong>Phone:</strong> [Your Phone]
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
