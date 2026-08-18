'use client';

import { useState } from 'react';

export default function ROICalculator() {
  const [engineers, setEngineers] = useState(50);
  const [distractionHours, setDistractionHours] = useState(2.5);
  const [engineerCost, setEngineerCost] = useState(150000);
  const [energyCosts, setEnergyCosts] = useState(10000);
  const [showResults, setShowResults] = useState(false);

  const calculateROI = () => {
    setShowResults(true);
  };

  // Current State Calculations
  const dailyLostHours = engineers * distractionHours;
  const annualLostHours = dailyLostHours * 250;
  const hourlyCost = engineerCost / 2000;
  const annualProductivityCost = annualLostHours * hourlyCost;
  const annualEnergyCost = energyCosts * 12;
  const totalAnnualCost = annualProductivityCost + annualEnergyCost;

  // With ByeBut Calculations
  const recoveryRate = 0.60;
  const recoveredHoursDaily = dailyLostHours * recoveryRate;
  const recoveredHoursAnnual = recoveredHoursDaily * 250;
  const productivitySavings = recoveredHoursAnnual * hourlyCost;
  const energySavingsRate = 0.25;
  const energySavings = annualEnergyCost * energySavingsRate;
  const totalSavings = productivitySavings + energySavings;

  // Investment Calculations
  const monthlyInvestment = 2500;
  const annualInvestment = monthlyInvestment * 12;
  const roiMultiple = totalSavings / annualInvestment;
  const paybackWeeks = annualInvestment / (totalSavings / 52);

  const formatNumber = (num: number) => {
    return Math.round(num).toLocaleString();
  };

  const formatCurrency = (num: number) => {
    return '$' + formatNumber(num);
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">
            ByeBut ROI Calculator
          </h1>
          <p className="text-gray-600 text-lg">
            Calculate your potential savings from improved engineering productivity
          </p>
        </div>

        {/* Calculator Card */}
        <div className="bg-white rounded-2xl shadow-lg p-8 mb-8">
          <h2 className="text-2xl font-semibold text-gray-800 mb-6">
            Enter Your Team Details
          </h2>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Team Size */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Number of Engineers
              </label>
              <input
                type="number"
                value={engineers}
                onChange={(e) => setEngineers(parseInt(e.target.value) || 0)}
                min="1"
                max="500"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Total engineers in your organization
              </p>
            </div>

            {/* Distraction Hours */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Daily Distraction Hours per Engineer
              </label>
              <input
                type="number"
                value={distractionHours}
                onChange={(e) => setDistractionHours(parseFloat(e.target.value) || 0)}
                min="0.5"
                max="8"
                step="0.5"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Hours lost to social media, news, etc.
              </p>
            </div>

            {/* Engineer Cost */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Average Annual Engineer Cost ($)
              </label>
              <input
                type="number"
                value={engineerCost}
                onChange={(e) => setEngineerCost(parseInt(e.target.value) || 0)}
                min="50000"
                max="500000"
                step="10000"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Salary + benefits + overhead
              </p>
            </div>

            {/* Monthly Energy Costs */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Monthly Energy Costs ($)
              </label>
              <input
                type="number"
                value={energyCosts}
                onChange={(e) => setEnergyCosts(parseInt(e.target.value) || 0)}
                min="1000"
                max="100000"
                step="1000"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Current monthly energy spend for workstations
              </p>
            </div>
          </div>

          {/* Calculate Button */}
          <button
            onClick={calculateROI}
            className="w-full mt-6 bg-indigo-600 text-white py-4 rounded-lg font-semibold hover:bg-indigo-700 transition-colors"
          >
            Calculate My ROI
          </button>
        </div>

        {/* Results Section */}
        {showResults && (
          <>
            {/* Current State */}
            <div className="bg-white rounded-2xl shadow-lg p-8 mb-6">
              <h3 className="text-xl font-semibold text-gray-800 mb-4 flex items-center">
                <span className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center mr-3">
                  <svg
                    className="w-5 h-5 text-red-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </span>
                Current State (Without ByeBut)
              </h3>

              <div className="grid md:grid-cols-3 gap-4">
                <div className="bg-red-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Daily Lost Productivity</p>
                  <p className="text-2xl font-bold text-red-700">
                    {formatNumber(dailyLostHours)} hours
                  </p>
                </div>
                <div className="bg-red-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Annual Productivity Cost</p>
                  <p className="text-2xl font-bold text-red-700">
                    {formatCurrency(annualProductivityCost)}
                  </p>
                </div>
                <div className="bg-red-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Annual Energy Cost</p>
                  <p className="text-2xl font-bold text-red-700">
                    {formatCurrency(annualEnergyCost)}
                  </p>
                </div>
              </div>

              <div className="mt-4 bg-red-100 rounded-lg p-4">
                <p className="text-sm text-gray-600">Total Annual Cost</p>
                <p className="text-3xl font-bold text-red-800">
                  {formatCurrency(totalAnnualCost)}
                </p>
              </div>
            </div>

            {/* With ByeBut */}
            <div className="bg-gradient-to-r from-green-600 to-emerald-600 rounded-2xl shadow-lg p-8 mb-6 text-white">
              <h3 className="text-xl font-semibold mb-4 flex items-center">
                <span className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center mr-3">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M13 10V3L4 14h7v7l9-11h-7z"
                    />
                  </svg>
                </span>
                With ByeBut (90 Days Implementation)
              </h3>

              <div className="grid md:grid-cols-3 gap-4">
                <div className="bg-white/20 rounded-lg p-4">
                  <p className="text-sm text-white/80">Recovered Productivity</p>
                  <p className="text-2xl font-bold">
                    {formatNumber(recoveredHoursDaily)} hours/day
                  </p>
                </div>
                <div className="bg-white/20 rounded-lg p-4">
                  <p className="text-sm text-white/80">Annual Productivity Savings</p>
                  <p className="text-2xl font-bold">
                    {formatCurrency(productivitySavings)}
                  </p>
                </div>
                <div className="bg-white/20 rounded-lg p-4">
                  <p className="text-sm text-white/80">Annual Energy Savings</p>
                  <p className="text-2xl font-bold">
                    {formatCurrency(energySavings)}
                  </p>
                </div>
              </div>

              <div className="mt-4 bg-white/20 rounded-lg p-4">
                <p className="text-sm text-white/80">Total Annual Savings</p>
                <p className="text-3xl font-bold">
                  {formatCurrency(totalSavings)}
                </p>
              </div>
            </div>

            {/* Investment & ROI */}
            <div className="bg-white rounded-2xl shadow-lg p-8 mb-6">
              <h3 className="text-xl font-semibold text-gray-800 mb-4 flex items-center">
                <span className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center mr-3">
                  <svg
                    className="w-5 h-5 text-green-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </span>
                Investment & ROI Analysis
              </h3>

              <div className="grid md:grid-cols-4 gap-4">
                <div className="bg-blue-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Monthly Investment</p>
                  <p className="text-2xl font-bold text-blue-700">
                    {formatCurrency(monthlyInvestment)}
                  </p>
                </div>
                <div className="bg-blue-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Annual Investment</p>
                  <p className="text-2xl font-bold text-blue-700">
                    {formatCurrency(annualInvestment)}
                  </p>
                </div>
                <div className="bg-green-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">ROI Multiple</p>
                  <p className="text-2xl font-bold text-green-700">
                    {roiMultiple.toFixed(1)}x
                  </p>
                </div>
                <div className="bg-green-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Payback Period</p>
                  <p className="text-2xl font-bold text-green-700">
                    {paybackWeeks.toFixed(1)} weeks
                  </p>
                </div>
              </div>
            </div>

            {/* CTA */}
            <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl p-8 text-white text-center">
              <h3 className="text-2xl font-bold mb-2">
                Ready to Achieve These Results?
              </h3>
              <p className="text-white/80 mb-6">
                Book a 15-minute demo to see how ByeBut can transform your engineering team's
                productivity
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <a
                  href="https://calendly.com/byebut/demo"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-white text-indigo-600 px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition-colors"
                >
                  Book Your Demo
                </a>
                <a
                  href="/tech-startups"
                  className="border-2 border-white text-white px-8 py-3 rounded-lg font-semibold hover:bg-white/10 transition-colors"
                >
                  Learn More
                </a>
              </div>
            </div>
          </>
        )}

        {/* Footer Note */}
        <div className="text-center text-gray-500 text-sm mt-8">
          <p>
            * Calculations based on average customer results. Your actual results may vary.
          </p>
          <p className="mt-1">
            ByeBut helps engineering teams recover 35% of lost productivity while reducing
            energy costs by 25%.
          </p>
        </div>
      </div>
    </div>
  );
}