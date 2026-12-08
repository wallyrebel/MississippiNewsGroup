import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from audit_publication import review_posts


class PublicCoverageTests(unittest.TestCase):
    def test_late_archived_bulletin_is_excluded_but_new_storm_reporting_counts(self):
        posts = review_posts([
            ("December 6 weather outlook", "/archive", "<p>Archive correction, December 8, 2026. "
             "It first appeared here on December 8 without the original date. The text below describes the December 6 outlook.</p>"),
            ("Survey confirms storm damage", "/survey", "The weather service released the results of its field survey today."),
        ])
        self.assertIn("archived bulletin published late", posts[0]["exclusions"])
        self.assertEqual(posts[1]["exclusions"], [])

    def test_sportsbook_signup_offer_is_excluded_and_reporting_about_regulation_counts(self):
        posts = review_posts([
            ("BetMGM offers new users first-bet refund up to $1,500 with code FOXNEWS", "/offer",
             "New users must enter the bonus code to receive a refund in bonus bets."),
            ("Commission reviews sportsbook signup offers", "/hearing",
             "The gaming commission heard testimony about how bonus bets are advertised."),
        ])
        self.assertIn("sportsbook signup promotion", posts[0]["exclusions"])
        self.assertEqual(posts[1]["exclusions"], [])

    def test_literal_null_with_source_credit_is_not_a_news_story(self):
        posts = review_posts([
            ("null", "/placeholder", '<p>null</p><p><em>Source: <a href="/feed">Original Article</a></em></p>'),
            ("Road update", "/empty-body", "<p>Null.</p>"),
            ("Court declares vote null", "/article", "The court declared the November vote null."),
        ])
        self.assertIn("placeholder title or body", posts[0]["exclusions"])
        self.assertIn("placeholder title or body", posts[1]["exclusions"])
        self.assertEqual(posts[2]["exclusions"], [])

    def test_duplicate_body_title_only_and_short_service_notice(self):
        posts = review_posts([
            ("Road closure", "/original", "<p>Oak Street closes at noon for water repairs.</p>"),
            ("Work on Oak Street", "/copy", "<p>Oak Street closes at noon for water repairs!</p>"),
            ("Wind advisory", "/title-only", "Wind advisory."),
            ("Weather update", "/weather", "Wind is expected across the forecast area."),
        ])
        self.assertEqual(posts[0]["exclusions"], [])
        self.assertEqual(posts[0]["editorial_review"], ["under 45 words"])
        self.assertIn("repeated article text", posts[1]["exclusions"])
        self.assertIn("body repeats headline", posts[2]["exclusions"])
        self.assertEqual(posts[3]["exclusions"], [])
        self.assertEqual(len(posts[3]["editorial_review"]), 2)

    def test_overlapping_forecasts_get_editorial_review(self):
        posts = review_posts([
            ("Rain overnight", "/early", "The National Weather Service in Jackson expects widespread rain tonight into Wednesday. Higher rainfall totals are more likely along and east of Interstate 55."),
            ("Wednesday forecast", "/later", "The National Weather Service in Jackson expects widespread rain tonight through Wednesday, with higher rainfall totals more likely along and east of Interstate 55."),
            ("Flood warning", "/distinct", "Flooding closed Oak Street and the county bridge Monday. The sheriff opened an emergency shelter at the high school."),
        ])
        self.assertIn("check for overlapping coverage with another brief", posts[1]["editorial_review"])
        self.assertEqual(posts[1]["exclusions"], [])
        self.assertEqual(posts[2]["editorial_review"], ["under 45 words"])
