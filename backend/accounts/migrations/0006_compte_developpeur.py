
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0005_liens_de_compte"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="is_developer",
            field=models.BooleanField(
                db_default=False, default=False, verbose_name="développeur"
            ),
        ),
    ]
