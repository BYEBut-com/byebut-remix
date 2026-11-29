import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service - ByeBut',
  description: 'Terms of service for ByeBut digital wellness platform',
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-lg p-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-6">Terms of Service</h1>
        <p className="text-sm text-gray-500 mb-8">Last updated: August 15, 2026</p>

        <div className="prose prose-lg max-w-none space-y-6">
          <section>
            <h2 className="text-xl font-semibold text-gray-900">1. Acceptance of Terms</h2>
            <p className="text-gray-700">
              By accessing or using ByeBut, you agree to be bound by these Terms of Service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">2. Service Description</h2>
            <p className="text-gray-700">ByeBut provides digital wellness services including:</p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>Screen time tracking and management</li>
              <li>Digital wellness insights and recommendations</li>
              <li>
                Device management for families, enterprises, schools, government, healthcare,
                casino, retail, office, video studio, tech startups, Web3, and ESG
              </li>
              <li>Aggregated analytics and benchmarking (with consent)</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">3. User Responsibilities</h2>
            <p className="text-gray-700">Users are responsible for:</p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>Maintaining the security of their account credentials</li>
              <li>Providing accurate information during registration</li>
              <li>Complying with all applicable laws and regulations</li>
              <li>Not using the service for illegal or harmful purposes</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">
              4. Data Usage and Aggregated Insights
            </h2>
            <p className="text-gray-700">
              <strong>Consent-Based Data Sharing:</strong>
            </p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>We may use anonymized, aggregated data for industry benchmarking</li>
              <li>This requires your explicit opt-in consent</li>
              <li>You can revoke this consent at any time</li>
              <li>Individual data is NEVER sold or shared without consent</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">5. Payment Terms</h2>
            <p className="text-gray-700">
              <strong>Enterprise and Institutional Plans:</strong>
            </p>
            <ul className="list-disc pl-6 text-gray-700 space-y-2">
              <li>Pricing is based on device count and deployment type</li>
              <li>Setup fees apply for enterprise deployments</li>
              <li>Annual billing cycles with custom options available</li>
              <li>Payment required within 30 days of invoice</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">6. Intellectual Property</h2>
            <p className="text-gray-700">
              All content, features, and functionality of ByeBut are owned by ByeBut and protected
              by intellectual property laws.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">7. Limitation of Liability</h2>
            <p className="text-gray-700">
              ByeBut is not liable for any indirect, incidental, special, or consequential damages
              arising from use of the service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">8. Termination</h2>
            <p className="text-gray-700">
              We reserve the right to terminate accounts that violate these terms. Users may
              terminate their account at any time.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900">9. Governing Law</h2>
            <p className="text-gray-700">
              These terms are governed by the laws of [Your Jurisdiction].
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
