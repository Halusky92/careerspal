import React from "react";

const AccessibilityStatement: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-white">Accessibility</h1>
      <p className="mt-2 text-sm text-white/75">We work to keep the board usable.</p>

      <div className="mt-6 rounded-xl border border-[#4A4568] bg-[#353050] p-5 sm:p-6 space-y-6 text-sm text-[#C4BED4] leading-relaxed">
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">Commitment</h2>
          <p className="mt-2">
            CareersPal should be usable by people with disabilities. We keep improving the site against WCAG 2.1 AA.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">Status</h2>
          <p className="mt-2">
            The site is partially conformant with WCAG 2.1 level AA. Some pages may not fully meet that standard yet.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">Feedback</h2>
          <p className="mt-2">
            If something is hard to use, email{" "}
            <a href="mailto:info@careerspal.com" className="text-[#5EEAD4] hover:underline">
              info@careerspal.com
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
};

export default AccessibilityStatement;
