# User Guide

This guide explains how end users interact with the CRM UI: logging in, navigating, creating and finding records.

## Getting started
- Open the app in your browser (development: http://localhost:5173 or via the frontend container)
- Login using your account credentials. If you don't have an account, ask an admin to create one.

## Top-level navigation
- Dashboard: quick stats and Quick Actions (Create Company → Contact → Deal)
- Contacts: list and contact detail (contact detail shows related activities and deals)
- Companies: list companies (accounts)
- Deals: the Deals Pipeline view (kanban-style by stage)
- Activities: timeline of calls/emails/tasks/notes
- Users: list of users; click a user to open the User detail (activities + owned deals)

## Deals Pipeline
- Create Deal: use the + Create Deal button (Owner defaults to logged-in user). Fields: name, company (required), primary contact (optional), value, stage.
- My deals: toggle filters the pipeline to show only deals you own.
- Filters: you can filter by Deal name, Company, Contact and Stage. Use Apply to load filtered results.
- Move stage: Change stage using the dropdown inside a deal card.

## Activities
- Create new activities from the Activities page or on a Contact/Deal. Activities can be type: call, email, meeting, task, note.
- Activities include optional links to contact and deal and show the user who created/owns the activity.

## Contacts and Companies
- Contact detail: shows contact fields, related activities and deals. Use the Activity form to link a new activity to a contact.
- Company (Account): create and edit companies from Companies page. Deal must be associated with a Company.

## Users
- User list: admins can create users. Click a user's name to open their detail page (shows activities and deals they own).

## Tips
- Use the search/filter bar in Deals for fast triage (My deals + filters + Apply).
- If a filter returns nothing, clear filters and try broader criteria.

If you need something added to this guide (screenshots, workflows), open a PR in the `docs/` folder.
