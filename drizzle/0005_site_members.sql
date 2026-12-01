CREATE TABLE "site_member" (
	"email" text PRIMARY KEY NOT NULL,
	"role" text DEFAULT 'author' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
