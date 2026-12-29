ALTER TABLE "rooms" ADD COLUMN "tasks_on" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "tasks_revealed" boolean DEFAULT false NOT NULL;