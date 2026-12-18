import { useEffect, useState } from 'react';
import { ArrowRight, Download, FileText } from 'lucide-react';
import { fetchResearchPaper } from '../lib/api.ts';
import type { ResearchPaperData } from '../types/fraud.ts';

export function ResearchPaperView() {
  const [paper, setPaper] = useState<ResearchPaperData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  useEffect(() => {
    let active = true;
    fetchResearchPaper()
      .then((res) => {
        if (active) setPaper(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load paper details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 rounded-lg border border-slate-200 bg-white animate-pulse" />
        <div className="h-64 rounded-lg border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  if (error || !paper) {
    return (
      <div className="rounded-lg border border-red-200 bg-white p-6 text-sm text-red-700">
        {error ?? 'Research metadata unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Paper Title & Authors Header */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs font-medium text-slate-500">
              IEEE Research Foundation · {paper.department} · {paper.institution}, {paper.location}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {paper.title}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">{paper.abstract}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowPdfPreview((v) => !v)}
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              {showPdfPreview ? 'Hide PDF Reader' : 'Read Original PDF'}
            </button>
            <a
              href={paper.pdfPath}
              download="Credit_Card_Fraud_Detection_IEEE_Paper.pdf"
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Paper PDF
            </a>
          </div>
        </div>

        {/* Authors Row */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2 xl:grid-cols-4">
          {paper.authors.map((author) => (
            <div key={author.email}>
              <p className="text-xs text-slate-500">{author.order} Author</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">{author.name}</p>
              <p className="mt-0.5 font-mono text-xs text-slate-500 truncate">{author.email}</p>
            </div>
          ))}
        </div>

        {/* Index Terms (Unboxed text separated by middle dots) */}
        <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span className="font-semibold text-slate-700 mr-2">Index Terms:</span>
          {paper.indexTerms.join(' · ')}
        </div>
      </section>

      {/* Collapsible Embedded Original PDF */}
      {showPdfPreview && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between px-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Original IEEE Conference Paper Preview
            </h2>
            <button
              type="button"
              onClick={() => setShowPdfPreview(false)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Close Preview
            </button>
          </div>
          <iframe
            src={paper.pdfPath}
            title="IEEE Credit Card Fraud Detection Paper PDF"
            className="h-[640px] w-full rounded border border-slate-200 bg-slate-50"
          />
        </section>
      )}

      {/* System Architecture Flow Diagram (Fig. 2 & Fig. 5) */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            System Architecture &amp; Decision Workflow (Fig. 2 &amp; Fig. 5)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            End-to-end payment gateway scrutiny implemented across the Express backend and React console
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-5 items-stretch">
          {[
            {
              step: '01',
              title: 'Transaction Input',
              desc: 'Card swipe or online payment captures amount, timestamp, merchant MCC, location, and velocity.',
            },
            {
              step: '02',
              title: 'Terminal Check',
              desc: 'Verifies card active status, PIN/EMV credentials, and single-transaction ceiling before ML scoring.',
            },
            {
              step: '03',
              title: 'Feature Scaling & ML',
              desc: 'Standardizes inputs and evaluates Logistic Regression, DT, RF, SVM, GBDT, and Neural Network.',
            },
            {
              step: '04',
              title: 'Fraud Risk Score',
              desc: 'Computes fraud probability and explainable feature impacts to approve, flag, or hold payment.',
            },
            {
              step: '05',
              title: 'Investigator Feedback',
              desc: 'Suspicious transactions route to investigators who confirm fraud or clear false positives.',
            },
          ].map((node, index) => (
            <div key={node.step} className="relative flex flex-col justify-between rounded-md border border-slate-200 bg-slate-50 p-4">
              <div>
                <span className="font-mono text-xs font-semibold text-blue-700">{node.step}</span>
                <h3 className="mt-1 text-sm font-semibold text-slate-900">{node.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{node.desc}</p>
              </div>
              {index < 4 && (
                <ArrowRight
                  className="hidden md:block absolute -right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 bg-white rounded-full"
                  aria-hidden="true"
                />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 7-Stage Methodology + Table I Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <section className="rounded-lg border border-slate-200 bg-white p-6 xl:col-span-7">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
            Seven-Stage Machine Learning Methodology
          </h2>
          <ol className="mt-4 divide-y divide-slate-100">
            {paper.methodologyStages.map((stage) => (
              <li key={stage.step} className="py-3.5 first:pt-1 last:pb-0">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums shrink-0">
                    {String(stage.step).padStart(2, '0')}.
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{stage.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{stage.summary}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="space-y-6 xl:col-span-5">
          {/* Table I */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Table I — Comparison of Financial Fraud Detection Methods
            </h2>
            <div className="mt-4 overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Method</th>
                    <th className="px-4 py-2.5 font-semibold">Data Type</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Accuracy (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paper.tableOne.map((row) => (
                    <tr key={row.method}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{row.method}</td>
                      <td className="px-4 py-2.5 text-slate-600">{row.dataType}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {row.accuracy.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Financial Fraud Categorization (Fig. 3) */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              Categorization of Financial Fraud (Fig. 3)
            </h2>
            <div className="mt-4 space-y-4">
              {paper.fraudTaxonomy.map((group) => (
                <div key={group.category}>
                  <h3 className="text-xs font-semibold text-slate-900">{group.category}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {group.subtypes.join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Future Scope & References */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <section className="rounded-lg border border-slate-200 bg-white p-6 xl:col-span-5">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
            Future Research Scope
          </h2>
          <div className="mt-4 space-y-4">
            {paper.futureScope.map((item) => (
              <div key={item.title}>
                <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 xl:col-span-7">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
            Selected Literature References
          </h2>
          <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600">
            {paper.references.map((ref) => (
              <li key={ref.id} className="flex gap-2.5">
                <span className="font-mono font-semibold text-slate-500 tabular-nums shrink-0">
                  [{ref.id}]
                </span>
                <span>{ref.citation}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
