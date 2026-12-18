import type { ResearchPaperData } from '../types/fraud.ts';

export const RESEARCH_PAPER_DATA: ResearchPaperData = {
  title: 'Credit Card Fraud Detection Using Machine Learning Techniques',
  institution: 'Narasaraopeta Engineering College',
  department: 'Department of CSE (Cyber Security)',
  location: 'Narasaraopeta, India',
  pdfPath: '/assets/aistudio/IEEE_Conference_Template__1___Copy__37d86584.pdf',
  authors: [
    { order: '1st', name: 'N. Siva Rama Krishna', email: 'sivakrishnahani03@gmail.com' },
    { order: '2nd', name: 'P. Harshiya', email: 'harshiyap23@gmail.com' },
    { order: '3rd', name: 'P. Tirumala', email: 'tirumala9398128619@gmail.com' },
    { order: '4th', name: 'G. Vijay Nagaraju Kumar', email: 'Vijaynagaraj0852@gmail.com' },
  ],
  abstract:
    'Credit card fraud has become an important security concern with the rapid growth of digital payment systems. Fraudulent transactions can result in financial losses and reduce customer confidence in electronic payment services. Traditional rule-based approaches may have difficulty identifying changing fraud patterns, creating a need for data-driven detection methods. This study investigates Logistic Regression, Decision Tree, Random Forest, Support Vector Machine, and Neural Network models across data preprocessing, feature selection, class imbalance handling, model training, and comparative evaluation using accuracy, precision, recall, and F1-score.',
  indexTerms: [
    'Credit card fraud detection',
    'Machine learning',
    'Fraud prediction',
    'Transaction classification',
    'Random Forest',
    'Logistic Regression',
    'Support Vector Machine',
    'Decision Tree',
    'Class imbalance',
  ],
  tableOne: [
    { method: 'Random Forest', dataType: 'Structured', accuracy: 94.2 },
    { method: 'Neural Networks', dataType: 'Sequential', accuracy: 97.8 },
    { method: 'Gradient Boosting', dataType: 'Mixed', accuracy: 96.5 },
  ],
  methodologyStages: [
    {
      step: 1,
      title: 'Data Collection',
      summary:
        'Gather historical credit card transaction records carrying timestamp, transaction amount, merchant context, location signals, and legitimate/fraudulent labels.',
    },
    {
      step: 2,
      title: 'Data Preprocessing',
      summary:
        'Clean raw banking records by imputing missing entries, eliminating duplicate transactions, fixing formatting inconsistencies, and scaling numeric attributes uniformly.',
    },
    {
      step: 3,
      title: 'Feature Selection',
      summary:
        'Narrow transaction attributes to the most informative fraud indicators—such as spending ratio to habit, burst velocity, and geographic jump—reducing noise and compute load.',
    },
    {
      step: 4,
      title: 'Data Splitting & Imbalance Handling',
      summary:
        'Partition cleaned data into stratified training and independent test sets, applying SMOTE oversampling or selective undersampling on the training set so minority fraud cases are properly learned.',
    },
    {
      step: 5,
      title: 'Model Training',
      summary:
        'Train Logistic Regression, Decision Tree, Random Forest, Support Vector Machine, Gradient Boosting, and Neural Network classifiers to separate legitimate spending from anomalies.',
    },
    {
      step: 6,
      title: 'Model Evaluation',
      summary:
        'Measure generalization on unseen test records using Accuracy, Precision, Recall, F1-score, Specificity, Confusion Matrix, and ROC-AUC to balance fraud capture against false alarms.',
    },
    {
      step: 7,
      title: 'Fraud Detection & Feedback Loop',
      summary:
        'Deploy the top-performing classifier to evaluate incoming transactions alongside terminal checks, routing flagged alerts to investigators whose feedback refines future detection.',
    },
  ],
  fraudTaxonomy: [
    {
      category: 'Bank Fraud',
      subtypes: [
        'Money & Account Fraud',
        'Mobile Banking Fraud',
        'Cash Fraud',
        'Credit Fraud (Credit Default, Credit Application Fraud, Credit Card Fraud)',
      ],
    },
    {
      category: 'Insurance Fraud',
      subtypes: ['Automobile Insurance Fraud', 'Healthcare Claims Fraud', 'Real Estate & Property Claims'],
    },
    {
      category: 'Corporation Fraud',
      subtypes: ['Financial Statement Fraud', 'Securities & Products Statement Fraud'],
    },
    {
      category: 'Taxation & Mortgage Fraud',
      subtypes: ['Tax Evasion & Filing Manipulation', 'Property Valuation & Profit Misrepresentation'],
    },
  ],
  futureScope: [
    {
      title: 'Richer Behavioral & Geographic Signals',
      detail:
        'Expanding datasets with longitudinal user spending rhythms and geographic history to give models deeper context on unusual activity.',
    },
    {
      title: 'Lightweight Real-Time Edge Models',
      detail:
        'Designing resource-efficient classifiers capable of running on payment gateways or decentralized bank nodes for sub-second fraud interception.',
    },
    {
      title: 'Adaptive Self-Updating Mechanisms',
      detail:
        'Continuous online learning loops that evolve automatically as fraudsters develop new attack vectors beyond static historical patterns.',
    },
    {
      title: 'Explainable AI (XAI) & Encryption',
      detail:
        'Surfacing transparent feature-level decision explanations for banks, customers, and regulators while protecting sensitive financial data with strong encryption.',
    },
  ],
  references: [
    {
      id: 1,
      citation:
        'Awoyemi, J. O., Adetunmbi, A. O., & Oluwadare, S. A. "Credit Card Fraud Detection using Machine Learning techniques: A comparative analysis." IEEE ICCNI, pp. 1–9, 2017.',
    },
    {
      id: 2,
      citation:
        'Sailusha, R., Gnaneswar, V., Ramesh, R., & Rao, G. R. "Credit Card Fraud Detection using Machine Learning." IEEE ICICCS, pp. 1264–1270, 2020.',
    },
    {
      id: 3,
      citation:
        'Saheed, Y. K., Baba, U. A., & Raji, M. A. "Big data analytics for Credit Card Fraud Detection using supervised Machine Learning models." Emerald Publishing, pp. 31–56, 2022.',
    },
    {
      id: 4,
      citation:
        'Popat, R. R., & Chaudhary, J. "A survey on Credit Card Fraud Detection using Machine Learning." IEEE ICOEI, pp. 1120–1125, 2018.',
    },
    {
      id: 5,
      citation:
        'Delamaire, L., Abdou, H. A. H., & Pointon, J. "Credit card fraud and detection techniques: a review." Banks and Bank Systems, 4(2), 2009.',
    },
    {
      id: 6,
      citation:
        'Abdallah, A., Maarof, M. A., & Zainal, A. "Fraud detection system: A survey." Journal of Network and Computer Applications, 68, pp. 90–113, 2016.',
    },
    {
      id: 7,
      citation:
        'Bhattacharyya, S., Jha, S., Tharakunnel, K., & Westland, J. C. "Data mining for credit card fraud: A comparative study." Decision Support Systems, 50(3), pp. 602–613, 2011.',
    },
    {
      id: 8,
      citation:
        'Ashtiani, M. N., & Raahemi, B. "Intelligent fraud detection in financial statements using Machine Learning and data mining: a systematic literature review." IEEE Access, 2021.',
    },
    {
      id: 9,
      citation:
        'Panigrahi, S., Kundu, A., Sural, S., & Majumdar, A. K. "Credit card fraud detection: A fusion approach using Dempster–Shafer theory and Bayesian learning." Information Fusion, 10(4), pp. 354–363, 2009.',
    },
    {
      id: 10,
      citation:
        'West, J., & Bhattacharya, M. "Intelligent financial fraud detection: a comprehensive review." Computers & Security, 57, pp. 47–66, 2016.',
    },
  ],
};
