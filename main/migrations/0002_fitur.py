from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("main", "0001_initial")]
    operations = [
        migrations.AddField("shop", "closed", models.BooleanField(default=False)),
        migrations.AddField("menuitem", "soldOut", models.BooleanField(default=False)),
        migrations.AddField("order", "ratings", models.JSONField(blank=True, default=dict)),
    ]
