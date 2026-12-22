# Formal Software Requirements Specification (SRS)

**Course:** CSC-106 | Software Engineering 1  
**Instructor:** John Mark Correa  
**Date:** September 25, 2026  
**Project Basis:** Approved Student Project Proposal  
**Project Title:** Swale: A Web-Based Item Sale and Swap Management System for Caraga State University  
**Group Members:** Kimberly Jean A. Elangga, Dave Ian P. Legaspi, Florence D. Reyes  

---

## I. Introduction

### Purpose
This Software Requirements Specification (SRS) defines the functional and non-functional requirements of Swale, a web-based item sale and swap management system for Caraga State University (CSU). It formalizes the requirements identified in Laboratory Worksheet 4 and serves as the requirements baseline for the prototyping, UML modeling, system design, implementation, and testing activities that follow in this course.

### Scope
Swale allows currently enrolled CSU students, together with CSU faculty and staff, to create item listings for sale or swap, browse and search listings, communicate through in-app messaging, track the status of their listings and transactions, and receive a system-generated fair top-up suggestion when swapping items of unequal value. Registration is restricted to holders of official CSU email addresses. Online payment processing, formal dispute arbitration, and a native mobile application are outside the scope of Version 1.

### Intended Audience
This document is intended for the thesis development team (analysts, designers, developers, and testers), the course instructor/panel evaluating the project, and future maintainers of the system. It also serves as a shared reference for the system's stakeholders—CSU students, faculty, and staff—on what Swale will and will not do.

### Definitions and Acronyms
- **SRS** — Software Requirements Specification
- **FR** — Functional Requirement
- **NFR** — Non-Functional Requirement
- **CSU** — Caraga State University
- **Listing** — An entry created by a user describing an item available for sale or swap
- **Top-up** — A suggested cash amount added by one party in a swap to balance an unequal exchange
- **Admin** — A user role with authority to moderate listings and accounts
- **UI** — User Interface

---

## II. Overall Description

- **Product Perspective:** Swale is a new, standalone, centralized web application—not an add-on to an existing CSU system—though it depends on CSU's institutional email server for account verification. It is designed to replace the current informal practice of trading items through Facebook groups by offering a dedicated, verified, mobile-responsive platform.
- **Product Functions:** At a high level, Swale lets users (1) register and verify accounts through their CSU email, (2) create, edit, and delete item listings, (3) browse, search, and filter listings, (4) message other users about a listing, (5) receive and negotiate a system-suggested fair top-up for unequal swaps, (6) track the status of their listings and transactions, and (7) report suspicious or misleading listings for admin review.
- **User Classes and Characteristics:**
  - **CSU Students (primary users):** The main buyers, sellers, and swappers on the platform; assumed to be comfortable with typical web/mobile apps.
  - **CSU Faculty and Staff (secondary users):** Occasional users with similar needs to students but a lower expected frequency of use.
  - **Admin:** A small number of users responsible for reviewing flagged listings and suspending accounts or listings.
- **Operating Environment:** Swale is a mobile-responsive web application accessed through standard desktop and mobile browsers. It relies on CSU's institutional email server for account verification and is intended to run on a low-cost hosting plan suitable for a small student-team budget.
- **Constraints:** A tools budget of ₱0–₱1,500 and a hosting budget of ₱1,000–₱3,000/year; a small thesis team using free/open-source tools; dependence on the availability of CSU's institutional email server; and the exclusion of online payments, formal dispute arbitration, and a native mobile app from Version 1.
- **Assumptions and Dependencies:** It is assumed that CSU's institutional email server will remain available and that every prospective user has access to an official CSU email account, basic digital literacy, and a device with a modern browser and internet connection. The fair top-up calculation depends on a maintained reference price/category table.

---

## III. Specific Requirements

This section formalizes the functional and non-functional requirements first identified in Laboratory Worksheet 4. Twelve functional requirements (FR-001 to FR-012) and nine non-functional requirements (NFR-001 to NFR-009) were reviewed and reworded, where necessary, into specific, testable "the system shall..." statements. These are presented in full in Sections IV and V below. Relevant external interface requirements are documented in Section VI, and the data entities the system must manage are documented in Section VII.

### System Constraints
The most significant limitation affecting implementation is the system's dependency on CSU's institutional email server for account verification (NFR-005): if that server is unavailable, new users cannot register and existing users cannot recover their passwords. The team's limited budget and small size also constrain technology choices to free or open-source tools and low-cost hosting. Because development follows an Agile Scrum, sprint-based approach, the system must be built in a modular way (NFR-008) so that features can be completed and refined incrementally within the team's available time and capacity.

### Requirements Traceability Matrix
Every functional and non-functional requirement in this SRS is traced to its stakeholder source and, where applicable, to a project objective from the approved Project Charter (e.g., Objective 1.1 on reducing item-finding time, Objective 1.2 on user satisfaction, and Objective 2.1 on top-up accuracy), or to the Risk Management Plan for risk-mitigation requirements. The complete matrix is presented in Section VIII.

### Requirements Validation
Each requirement was reviewed against the criteria of completeness, correctness, clarity, consistency, verifiability, modifiability, traceability, testability, unambiguity, and scope. The completed validation checklist is presented in Section IX. During this review, three previously vague requirements were rewritten to be more specific and testable; these are shown in Section X.

### Conclusion
This SRS formalizes the requirements for Swale, a CSU-exclusive web platform for listing, browsing, and messaging about items for sale or swap, distinguished by CSU-email verification and an automated fair top-up calculator for unequal swaps. Twelve functional requirements and nine non-functional requirements were documented, together with relevant interface and data requirements, system constraints, and a complete traceability matrix. Together, these requirements establish the baseline that will guide the prototyping, UML modeling, system design, implementation, and testing activities that follow in this course.

---

## IV. Functional Requirements

Transfer and formalize validated functional requirements from Worksheet 4. Identifiers FR-001 through FR-012 are used, consistent with the LW4 catalog.

| ID | Functional Requirement | Source / Stakeholder | Priority |
| :--- | :--- | :--- | :--- |
| FR-001 | The system shall allow a user to register an account using a valid official CSU email address and shall require the user to verify the account via a confirmation link or code sent to that email before the account is activated. | CSU Students, Faculty, Staff | High |
| FR-002 | The system shall allow a verified user to log in and log out using session-based authentication, and shall allow the user to recover a forgotten password through their verified CSU email. | CSU Students, Faculty, Staff | High |
| FR-003 | The system shall allow a verified user to create an item listing for sale or swap that includes at least one photo, a text description, a category, and a condition rating. | CSU Students, Faculty, Staff | High |
| FR-004 | The system shall allow the owner of a listing to edit the listing's details (including price or swap terms) or to delete the listing / mark it as no longer available. | Listing Owner | Medium |
| FR-005 | The system shall allow a user to browse all active listings and to search and filter listings by category, condition rating, and sale/swap type. | CSU Students, Faculty, Staff | High |
| FR-006 | The system shall allow a buyer and a seller to exchange in-app messages that are tied to a specific listing or transaction. | CSU Students, Faculty, Staff | High |
| FR-007 | The system shall automatically compute a suggested fair cash top-up amount when two items proposed for a swap are of unequal value, based on each item's category and condition rating against a maintained reference price/category table. | CSU Students | High |
| FR-008 | The system shall allow the parties negotiating a swap to manually adjust the system-suggested top-up amount before confirming the transaction. | CSU Students | Medium |
| FR-009 | The system shall allow a user to view and update the status of their own listings and transactions among the defined states: Available, Pending, and Completed. | CSU Students, Faculty, Staff | Medium |
| FR-010 | The system shall allow a user to report or flag a listing that appears suspicious, duplicate, or misleading. | CSU Students, Faculty, Staff | Medium |
| FR-011 | The system shall allow an admin to review flagged listings and to suspend or remove the associated accounts and/or listings. | App Admin | Low |
| FR-012 | The system shall allow a user to view a read-only history of their own completed sales and swaps. | CSU Students, Faculty, Staff | Low |

---

## V. Non-Functional Requirements

Identifiers NFR-001 through NFR-009 are used, consistent with the LW4 catalog.

| ID | Non-Functional Requirement | Category | Priority |
| :--- | :--- | :--- | :--- |
| NFR-001 | The system shall return search and listing results within 3 seconds under normal load conditions. | Performance | High |
| NFR-002 | The system's interface shall allow a first-time user to create or find a listing in a minimal number of steps, without requiring prior training. | Usability | High |
| NFR-003 | The system shall verify every account through an official CSU email address and shall transmit and store all user data using HTTPS/encryption. | Security | High |
| NFR-004 | The system shall correctly compute the suggested fair top-up amount for at least 75% of submitted swap requests. | Reliability / Accuracy | High |
| NFR-005 | The system's account verification and password-recovery functions shall be available whenever CSU's institutional email server is available. | Availability | Medium |
| NFR-006 | The system shall remain responsive as the number of registered CSU users and active listings grows beyond the initial pilot group. | Scalability | Medium |
| NFR-007 | The web application shall be mobile-responsive and shall function correctly on current versions of major desktop and mobile browsers. | Portability / Compatibility | High |
| NFR-008 | The system shall be built using a modular architecture so that individual features can be updated independently without requiring changes to unrelated modules. | Maintainability | Medium |
| NFR-009 | The system shall restrict visibility of in-app messages and user profile information to verified account holders only. | Security / Privacy | Medium |

---

## VI. External Interface Requirements

| Interface Type | Description | Related Requirement ID |
| :--- | :--- | :--- |
| User Interface | Web-based, mobile-responsive interface accessible through standard desktop and mobile browsers; provides screens for account registration, listing creation/browsing, messaging, and the fair top-up calculator. | FR-003, FR-005, FR-006, FR-007, NFR-002, NFR-007 |
| Hardware Interface | None beyond the end user's own desktop or mobile device with an internet connection; no specialized or proprietary hardware is required. | NFR-007 |
| Software Interface | Integrates with CSU's institutional email server/verification service to send confirmation links and password-recovery messages. | FR-001, FR-002, NFR-003, NFR-005 |
| Communication Interface | All client-server communication shall use HTTPS to protect data in transit between the user's browser and the Swale server. | NFR-003, NFR-009 |

---

## VII. Data Requirements

| Data Entity / Item | Description | Used By / Process | Notes |
| :--- | :--- | :--- | :--- |
| User Account | CSU email address, verification status, name, role (student/faculty/staff/admin), and hashed password. | Registration, Login, Password Recovery | Only official CSU emails are accepted. |
| Item Listing | Photo(s), description, category, condition rating, sale/swap type, price or swap terms, and status. | Create/Edit Listing, Browse/Search, Status Tracking | Owned by exactly one user account. |
| Reference Price/Category Table | Baseline value ranges per item category and condition, used to compute suggested top-up amounts. | Fair Top-up Calculator | Maintained and updated by the admin. |
| Message | Sender, recipient, related listing/transaction, timestamp, and message content. | In-App Messaging | Visible only to the verified parties involved. |
| Transaction/Listing Status Record | Listing ID, current status (Available/Pending/Completed), and status-change timestamps. | Status Tracking, Transaction History | Feeds the read-only transaction history view. |
| Flag/Report Record | Reporting user, reported listing, reason for the report, timestamp, and resolution. | Reporting, Admin Review | Reviewed and closed out by the admin. |

---

## VIII. Requirements Traceability Matrix

| Requirement ID | Requirement Summary | Source | Priority | Related Objective |
| :--- | :--- | :--- | :--- | :--- |
| FR-001 | CSU-email account registration & verification | CSU Students, Faculty, Staff | High | Core Scope – Project Proposal (CSU-exclusive verification) |
| FR-002 | Secure login/logout & password recovery | CSU Students, Faculty, Staff | High | Core Scope – Project Proposal |
| FR-003 | Create item listing (sale/swap) | CSU Students, Faculty, Staff | High | Core Scope – Project Proposal |
| FR-004 | Edit/delete own listing | Listing Owner | Medium | Core Scope – Project Proposal |
| FR-005 | Browse, search, and filter listings | CSU Students, Faculty, Staff | High | Objective 1.1 – reduce item-finding time to under 10 minutes |
| FR-006 | In-app messaging tied to a listing | CSU Students, Faculty, Staff | High | Core Scope – Project Proposal |
| FR-007 | Automated fair top-up calculation | CSU Students | Medium | Objective 2.1 – top-up accuracy |
| FR-008 | Manual negotiation/adjustment of top-up | CSU Students | Medium | Objective 2.1 – top-up accuracy |
| FR-009 | Listing/transaction status tracking | CSU Students, Faculty, Staff | Medium | Core Scope – Project Proposal |
| FR-010 | Report/flag suspicious listings | CSU Students, Faculty, Staff | Medium | Risk Management Plan – fake/duplicate listings |
| FR-011 | Admin review of flagged listings | App Admin | Low | Risk Management Plan – fake/duplicate listings |
| FR-012 | Read-only transaction history | CSU Students, Faculty, Staff | Low | Core Scope – Project Proposal |
| NFR-001 | 3-second search/listing response time | Performance | High | Objective 1.1 – reduce item-finding time |
| NFR-002 | Minimal-step, intuitive UI | Usability | High | Objective 1.2 – 4.5/5 user satisfaction score |
| NFR-003 | CSU-email verification + HTTPS/encryption | Security | High | Team Ethics Agreement |
| NFR-004 | ≥75% correct top-up computation | Reliability / Accuracy | High | Objective 2.1 – top-up accuracy |
| NFR-005 | Availability tied to CSU email server | Availability | Medium | Project Charter – technical constraint |
| NFR-006 | Responsiveness as users/listings scale | Scalability | Medium | Core Scope – campus-wide rollout |
| NFR-007 | Mobile-responsive, cross-browser support | Portability / Compatibility | High | Project Charter – Version 1 scope (no native app) |
| NFR-008 | Modular architecture | Maintainability | Medium | Development approach – Agile Scrum sprints |
| NFR-009 | Restricted visibility of messages/profile data | Security / Privacy | Medium | Team Ethics Agreement / risk mitigation |

---

## IX. Requirements Validation Checklist

| Criterion | Yes / No | Comments / Revision Needed |
| :--- | :--- | :--- |
| Complete | Yes | All FRs and NFRs from LW4 are carried over and none were dropped. |
| Correct | Yes | Each requirement was checked against the approved Project Proposal and Project Charter. |
| Clear | Yes | Requirements were reworded from general statements into specific "the system shall..." statements. |
| Consistent | Yes | Terminology (listing, swap, top-up, verified user, admin) is used uniformly throughout. |
| Verifiable | Yes | Requirements include measurable criteria where applicable (e.g., 3 seconds, 95%). |
| Modifiable | Yes | Each requirement is stated as a single, independent item with its own ID for easy updating. |
| Traceable | Yes | Every requirement is linked to a stakeholder/source and, where applicable, a project objective (Section VIII). |
| Testable | Yes | Requirements were rewritten to include concrete, checkable conditions instead of vague qualifiers. |
| Unambiguous | Yes | Subjective terms such as "easily" and "fast" were replaced with specific benchmarks. |
| Within Project Scope | Yes | Online payment processing, dispute arbitration, and a native mobile app were confirmed excluded per the approved proposal. |

---

## X. Quality Check: Improve Weak Requirements

Rewrite at least three weak or vague requirements from the team's initial work. Original and improved versions are shown below.

| Original Requirement | Problem Identified | Improved Requirement |
| :--- | :--- | :--- |
| The system should let users list items easily. | "Easily" is subjective and not testable; no minimum content for a listing is specified. | FR-003 – The system shall allow a verified user to create an item listing for sale or swap that includes at least one photo, a description, a category, and a condition rating. |
| The system should be fast. | "Fast" has no measurable benchmark, so a tester cannot determine pass/fail. | NFR-001 – The system shall return search and listing results within 3 seconds under normal load conditions. |
| The system should calculate the top-up fairly. | "Fairly" is ambiguous and gives no accuracy threshold to verify against. | NFR-004 – The system shall correctly compute the suggested fair top-up amount for at least 75% of submitted swap requests, based on a reference price/category table (see FR-007). |
| Users should be able to message each other. | Does not state that messaging must be scoped to a specific listing, which is needed to prevent unrelated/unsolicited messages. | FR-006 – The system shall allow a buyer and a seller to exchange in-app messages that are tied to a specific listing or transaction. |

---

## XI. Laboratory Reflection

**Which requirement was most difficult to formalize, and why?**  
The fair top-up requirement (FR-007, paired with NFR-004) was the most difficult to formalize. It was not enough to say the system "calculates a fair top-up." We had to define what the calculation is based on (condition rating against a reference price table) and set a measurable accuracy target (75% of submitted swap requests) so a tester could actually check whether it was satisfied.

**Which requirements from Worksheet 4 needed clarification or revision?**  
FR-002 needed clarification to explicitly include password recovery through the CSU email, which was implied but not stated in LW4. FR-004 and FR-009 were revised to spell out exactly what "editing" a listing covers and what the three status values (Available, Pending, Completed) mean, so both are unambiguous to a developer and a tester.

**Did you discover any missing requirements while preparing the SRS? Explain.**  
Yes. While formalizing FR-007, we realized the reference price/category table needed to be documented as its own data entity (Section VII) since the top-up calculation depends on it being created and kept up to date, even though LW4 did not list it separately. We also added the software interface requirement for CSU's email server (Section VI), since FR-001 and FR-002 both depend on it.

**Which requirement is most important to the success of your system? Why?**  
FR-001 (CSU-email account verification) is the most important requirement because it is Swale's key differentiator from informal Facebook trading groups. Without verified, CSU-exclusive accounts, the platform loses the trust and safety advantage that the rest of the system's features, including messaging, listings, and the top-up calculator, depend on.

**What did you learn about the difference between a project idea and a formal software specification?**  
We learned that a project idea can stay general, such as "users should be able to trade items fairly and safely," but a formal specification must turn that idea into statements that are specific enough to build from and precise enough to test. Writing this SRS showed us that words like "easily," "fast," and "fairly" are not requirements until they are backed by a concrete condition, such as a time limit, a step count, or an accuracy percentage.
